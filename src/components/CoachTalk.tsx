import { useEffect, useMemo, useRef, useState } from "react";
import { ACTION_GAME, ACTION_MOVE, ACTION_SKILLS, deleteSurfaceMessage, reduceSurfaces, writePath, type SurfaceModel } from "../../shared/a2ui.ts";
import type { CoachCandidate, CoachGeneration } from "../../shared/modelOutput.ts";
import { A2uiForm } from "./A2uiForm";
import { arrivalAt, fenAt, legalSans, locateSan, movePlayedAt, readPgn, type GameRead } from "../domain/chess";
import {
  applyTalkEffects,
  choiceSnapshot,
  replyToUtterance,
  resolveGameAction,
  resolveMoveAction,
  resolveSkillAction,
  type ConverseContext,
  type SampleReply,
} from "../domain/converse";
import { ageBandLabel, phaseLabel, tendencyLabel } from "../domain/labels";
import { requestCoachConverse, requestCoachModel, type ModelCitation } from "../domain/modelClient";
import { setTaught, updateLesson } from "../domain/state";
import { prepareOpening, reviewOpening, reviewRawOpening, taughtLine } from "../domain/talk";
import type { Position, TaughtChoice } from "../domain/types";
import { useCoach } from "../state/store";
import type { BoardArrow } from "./Board";
import { Board } from "./Board";
import { CitationNotes } from "./Citations";
import { ModelSuggest } from "./ModelSuggest";
import { SkillChart } from "./SkillChart";
import { Button, Field } from "./ui";

type ModelView = {
  generation: CoachGeneration;
  warnings: string[];
  citations: ModelCitation[];
};

type Turn = {
  id: number;
  role: "coach" | "system" | "model";
  text: string;
  tone?: "error";
  citationIds?: string[];
  generation?: ModelView;
};

export function CoachTalk({
  mode,
  studentId = "",
  gameId = "",
  positionId = "",
  showBoard,
}: {
  mode: "prepare" | "review";
  studentId?: string;
  gameId?: string;
  positionId?: string;
  showBoard: boolean;
}) {
  const { state, setState } = useCoach();
  const seededStudent = state.students.find((item) => item.id === studentId);
  const seededGame = state.games.find((item) => item.id === gameId);
  const seededLesson = seededGame ? state.lessons[seededGame.id] : undefined;
  const seededPosition =
    seededGame?.positions.find((item) => item.id === (positionId || seededLesson?.positionId)) ?? seededGame?.positions[0];
  const opening =
    mode === "prepare"
      ? prepareOpening
      : seededGame && !seededGame.precomputed
        ? reviewRawOpening(seededStudent?.name ?? "学员", seededGame.title)
        : reviewOpening(seededStudent?.name ?? "学员", seededGame?.title ?? "这盘棋", seededPosition?.title ?? "当前局面");

  const [pickedStudentId, setPickedStudentId] = useState(studentId);
  const [pickedGameId, setPickedGameId] = useState(gameId);
  const [activePositionId, setActivePositionId] = useState(positionId || seededPosition?.id || "");
  const [turns, setTurns] = useState<Turn[]>(() => [{ id: 0, role: "system", text: opening }]);
  const [draft, setDraft] = useState("");
  const [surfaces, setSurfaces] = useState<Record<string, SurfaceModel>>({});
  const [showChart, setShowChart] = useState(false);
  const [modelBusy, setModelBusy] = useState(false);
  const [boardPly, setBoardPly] = useState(seededPosition?.ply ?? 0);
  const [flipped, setFlipped] = useState(false);
  const nextId = useRef(1);
  const surfaceSerial = useRef(1);
  const seenPosition = useRef(positionId || seededPosition?.id || "");
  const logRef = useRef<HTMLDivElement>(null);

  const activeStudentId = mode === "review" ? studentId : pickedStudentId;
  const activeGameId = mode === "review" ? gameId : pickedGameId;
  const student = state.students.find((item) => item.id === activeStudentId) ?? null;
  const game =
    state.games.find((item) => item.id === activeGameId && (activeStudentId ? item.studentId === activeStudentId : true)) ??
    null;
  const lesson = game ? state.lessons[game.id] : undefined;
  const position =
    game?.positions.find((item) => item.id === (activePositionId || lesson?.positionId)) ??
    (mode === "review" ? (game?.positions[0] ?? null) : null);
  const pgnText = game?.pgn ?? "";
  const read = useMemo(() => (pgnText ? readPgn(pgnText) : null), [pgnText]);
  const legal = position && read && read.ok ? legalSans(read, position.ply) : [];
  const choice: TaughtChoice = position && lesson ? (lesson.taught[position.id] ?? { mode: "none" }) : { mode: "none" };
  const surfaceList = Object.values(surfaces);

  useEffect(() => {
    setBoardPly(position ? position.ply : 0);
  }, [game?.id, position?.id, position?.ply]);

  useEffect(() => {
    const node = logRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [turns, surfaceList.length]);

  useEffect(() => {
    if (mode !== "review" || !positionId) return;
    if (seenPosition.current === positionId) return;
    seenPosition.current = positionId;
    setActivePositionId(positionId);
    const next = state.games.find((item) => item.id === gameId)?.positions.find((item) => item.id === positionId);
    if (!next) return;
    pushTurn("system", `决定区换到「${next.title}」。对话跟着这个局面，草稿仍是同一份。`);
  }, [mode, positionId, gameId, state.games]);

  function pushTurn(role: Turn["role"], text: string, tone?: Turn["tone"], citationIds?: string[], generation?: ModelView) {
    setTurns((items) => [...items, { id: nextId.current++, role, text, tone, citationIds, generation }]);
  }

  function freshSurfaceId(): string {
    const id = `form-${String(surfaceSerial.current)}`;
    surfaceSerial.current += 1;
    return id;
  }

  function buildContext(): ConverseContext {
    return {
      mode,
      students: state.students,
      games: state.games,
      lessons: state.lessons,
      student,
      game,
      lesson: lesson ?? null,
      position,
      legal,
    };
  }

  function acceptSample(reply: SampleReply) {
    const applied = applyTalkEffects(state, reply.effects);
    if (applied.error) {
      pushTurn("system", applied.error, "error");
      return;
    }
    if (applied.state !== state) setState(applied.state);
    if (mode === "prepare" && reply.studentId) setPickedStudentId(reply.studentId);
    const nextGameId = applied.importedGameId || reply.gameId;
    if (mode === "prepare" && nextGameId) setPickedGameId(nextGameId);
    if (reply.positionId) {
      seenPosition.current = reply.positionId;
      setActivePositionId(reply.positionId);
    }
    if (reply.chart === "show") setShowChart(true);
    if (reply.chart === "hide") setShowChart(false);
    setSurfaces((current) =>
      reduceSurfaces(current, [
        ...Object.keys(current).map((id) => deleteSurfaceMessage(id)),
        ...reply.messages,
      ]),
    );
    reply.lines.forEach((line, index) => {
      pushTurn("system", line, undefined, index === reply.lines.length - 1 ? reply.citationIds : undefined);
    });
  }

  function send() {
    const text = draft.trim();
    if (!text || modelBusy) return;
    setDraft("");
    pushTurn("coach", text);
    const reply = replyToUtterance(text, buildContext(), freshSurfaceId());
    if (reply.source === "model-suggest") {
      setSurfaces((current) => reduceSurfaces(current, Object.keys(current).map((id) => deleteSurfaceMessage(id))));
      void askSuggest();
      return;
    }
    if (reply.source === "model-converse") {
      setSurfaces((current) => reduceSurfaces(current, Object.keys(current).map((id) => deleteSurfaceMessage(id))));
      void askConverse(text);
      return;
    }
    acceptSample(reply);
  }

  async function askSuggest() {
    if (!student || !game) {
      pushTurn("system", "先选定一盘棋，再请模型写建议。这次没有把样例当成模型结果。", "error");
      return;
    }
    const ply = position?.ply ?? boardPly;
    setModelBusy(true);
    const result = await requestCoachModel({
      kind: position ? "position" : "milestones",
      pgn: game.pgn,
      ply,
      title: position?.title || game.title,
      focus: lesson?.focus ?? game.initialFocus,
      student: {
        name: student.name,
        goal: student.goal,
        ageBand: ageBandLabel(student.ageBand),
        tendency: tendencyLabel(student.tendency),
        ratingLabel: student.ratingLabel,
      },
    });
    setModelBusy(false);
    if (!result.ok) {
      pushTurn("model", result.error, "error");
      return;
    }
    pushTurn("model", "", undefined, undefined, {
      generation: result.generation,
      warnings: result.warnings,
      citations: result.citations,
    });
  }

  async function askConverse(utterance: string) {
    setModelBusy(true);
    const result = await requestCoachConverse({
      utterance,
      mode,
      surfaceId: freshSurfaceId(),
      choices: choiceSnapshot(buildContext()),
      history: turns.slice(-8).map((turn) => ({
        role: turn.role === "coach" ? "coach" : "system",
        text: turn.text,
      })),
    });
    setModelBusy(false);
    if (!result.ok) {
      pushTurn("model", result.error, "error");
      return;
    }
    pushTurn("model", result.dialogue);
    for (const warning of result.warnings) pushTurn("system", warning);
    if (result.messages.length > 0) {
      setSurfaces((current) =>
        reduceSurfaces(current, [
          ...Object.keys(current).map((id) => deleteSurfaceMessage(id)),
          ...result.messages,
        ]),
      );
    }
  }

  function submitSurface(name: string, actionContext: Record<string, unknown>) {
    const ctx = buildContext();
    const result =
      name === ACTION_GAME
        ? resolveGameAction(actionContext, ctx)
        : name === ACTION_MOVE
          ? resolveMoveAction(actionContext, ctx)
          : name === ACTION_SKILLS
            ? resolveSkillAction(actionContext, ctx)
            : { ok: false as const, line: "这张表没有写完。" };
    if (!result.ok) {
      pushTurn("system", result.line);
      return;
    }
    pushTurn("coach", formAck(name, actionContext, ctx));
    acceptSample(result.reply);
  }

  function adoptGenerated(candidate: CoachCandidate) {
    if (!position || !game || !lesson) return;
    const known = position.candidates.some((item) => item.san === candidate.san);
    const nextChoice: TaughtChoice = known
      ? { mode: "candidate", san: candidate.san }
      : { mode: "custom", san: candidate.san, character: candidate.character };
    const targetGameId = game.id;
    const targetPositionId = position.id;
    setState((current) => {
      const currentLesson = current.lessons[targetGameId];
      if (!currentLesson) return current;
      return updateLesson(current, targetGameId, setTaught(currentLesson, targetPositionId, nextChoice));
    });
    pushTurn("coach", `这节先按 ${candidate.gloss}（${candidate.san}）来教。`);
    pushTurn("system", "已写入同一份草稿。可以改成建议之外的着法，也可以这节不指定。");
  }

  const boardOn = showBoard && Boolean(game && read && read.ok);
  const placeholder = mode === "prepare" ? "例如：帮小林准备下一节课" : "例如：看象正被盯着，或给技能打标记";

  return (
    <div className={boardOn ? "talk-with-board" : "talk-solo"}>
      {boardOn && game && read && read.ok ? (
        <TalkBoard
          gameColor={game.childColor}
          read={read}
          position={position ?? undefined}
          taughtSan={choice.mode === "none" ? null : choice.san}
          boardPly={boardPly}
          setBoardPly={setBoardPly}
          flipped={flipped}
          setFlipped={setFlipped}
        />
      ) : null}
      <div className="talk-column">
        <div className="talk" data-talk-mode={mode} data-talk-form={surfaceList.length > 0 ? "open" : "closed"} aria-label="教练对话">
          <div className="talk-log" ref={logRef} role="log">
            {turns.map((turn) => (
              <article
                key={turn.id}
                className={turn.tone === "error" ? "bubble error" : turn.role === "coach" ? "bubble coach" : "bubble"}
                data-source={turn.tone === "error" ? "error" : turn.role === "system" ? "sample" : turn.role}
              >
                <p className="speaker">{speaker(turn)}</p>
                {turn.text.split("\n").map((line, index) => (
                  <p key={`${String(turn.id)}-${String(index)}`}>{line}</p>
                ))}
                {turn.citationIds && turn.citationIds.length > 0 ? <CitationNotes ids={turn.citationIds} /> : null}
                {turn.generation ? (
                  <ModelSuggest
                    embedded
                    busy={false}
                    error=""
                    generation={turn.generation.generation}
                    warnings={turn.generation.warnings}
                    citations={turn.generation.citations}
                    askLabel=""
                    sampleStillThere
                    onAsk={() => undefined}
                    onAdopt={(item) => adoptGenerated(item)}
                    onSkills={() => {
                      const reply = replyToUtterance("给技能打标记", buildContext(), freshSurfaceId());
                      if (reply.source === "sample") acceptSample(reply);
                    }}
                  />
                ) : null}
              </article>
            ))}
          </div>
          {position && lesson ? (
            <div className="draft-strip" data-sync="draft">
              <p className="move-name" data-sync="taught">
                {taughtLine(position, choice, legal)}
              </p>
              <p data-sync="comment">评语：{(lesson.comments[position.id] ?? "").trim() || "还没写。"}</p>
            </div>
          ) : null}
          {surfaceList.map((surface) => (
            <A2uiForm
              key={surface.id}
              surface={surface}
              onChange={(path, value) => {
                setSurfaces((current) => {
                  const target = current[surface.id];
                  if (!target) return current;
                  return { ...current, [surface.id]: { ...target, data: writePath(target.data, path, value) } };
                });
              }}
              onAction={(name, actionContext) => submitSurface(name, actionContext)}
            />
          ))}
          {showChart && student ? (
            <div data-talk-chart="open">
              <SkillChart
                studentId={student.id}
                onOpenCell={(targetGameId, targetPositionId) => {
                  if (mode === "review" && targetGameId !== gameId) {
                    pushTurn("system", "这一格不在当前这盘。这边对话没有换局。");
                    return;
                  }
                  const targetGame = state.games.find((item) => item.id === targetGameId) ?? null;
                  const targetPosition = targetGame?.positions.find((item) => item.id === targetPositionId) ?? null;
                  if (!targetGame || !targetPosition) return;
                  const opened = replyToUtterance(targetPosition.title, {
                    ...buildContext(),
                    game: targetGame,
                    lesson: state.lessons[targetGameId] ?? null,
                    student: state.students.find((item) => item.id === targetGame.studentId) ?? student,
                    position: targetPosition,
                    legal: [],
                  }, freshSurfaceId());
                  if (opened.source === "sample") acceptSample(opened);
                }}
              />
            </div>
          ) : null}
          {student && game ? (
            <p className="quiet">
              给孩子看的内容不在这段对话里完成。{" "}
              <a href={`#/students/${student.id}/games/${game.id}/preview`}>打开现有预览页</a>
            </p>
          ) : null}
          <form
            className="talk-composer"
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <Field label="跟系统说">
              <input
                aria-label="跟系统说"
                value={draft}
                placeholder={placeholder}
                disabled={modelBusy}
                onChange={(event) => setDraft(event.target.value)}
              />
            </Field>
            <div className="actions">
              <Button type="submit" disabled={modelBusy || !draft.trim()}>
                {modelBusy ? "正在请模型" : "发送"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function speaker(turn: Turn): string {
  if (turn.tone === "error") return "没有生成";
  if (turn.role === "coach") return "教练";
  if (turn.role === "model") return "模型";
  return "系统建议 · 样例";
}

function formAck(name: string, actionContext: Record<string, unknown>, ctx: ConverseContext): string {
  if (name === ACTION_GAME) {
    const pgn = typeof actionContext.pgn === "string" ? actionContext.pgn.trim() : "";
    if (pgn) return "贴上一盘 PGN。";
    const gameId = firstText(actionContext.gameId);
    const title = ctx.games.find((item) => item.id === gameId)?.title;
    return title ? `选定「${title}」。` : "提交选谱。";
  }
  if (name === ACTION_MOVE) return "用表写下这节的着法。";
  if (name === ACTION_SKILLS) return "用表给技能打标记。";
  return "提交这张表。";
}

function firstText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (!Array.isArray(value)) return "";
  const found = value.find((item) => typeof item === "string" && item.trim());
  return typeof found === "string" ? found.trim() : "";
}

function TalkBoard({
  gameColor,
  read,
  position,
  taughtSan,
  boardPly,
  setBoardPly,
  flipped,
  setFlipped,
}: {
  gameColor: "w" | "b";
  read: GameRead;
  position: Position | undefined;
  taughtSan: string | null;
  boardPly: number;
  setBoardPly: (ply: number) => void;
  flipped: boolean;
  setFlipped: (value: boolean | ((value: boolean) => boolean)) => void;
}) {
  const orientation = flipped ? (gameColor === "w" ? "b" : "w") : gameColor;
  const browsing = position ? boardPly !== position.ply : false;
  const arrows = position && !browsing ? arrowsFor(position, taughtSan, read) : [];
  const arrival = arrivalAt(read, boardPly);
  return (
    <div className="board-col">
      <Board
        fen={fenAt(read, boardPly)}
        orientation={orientation}
        last={arrival ? { from: arrival.from, to: arrival.to } : null}
        arrows={arrows}
        watch={position && !browsing ? position.watchSquares : []}
        label={position ? `${position.title}，${phaseLabel(position.phase)}` : "导入的对局"}
      />
      <div className="actions">
        <Button kind="quiet" onClick={() => setFlipped((value) => !value)}>
          翻转棋盘
        </Button>
        {position && movePlayedAt(read, position.ply) ? (
          <Button kind="quiet" onClick={() => setBoardPly(browsing ? position.ply : position.ply + 1)}>
            {browsing ? "回到要决定的局面" : "看他实际走完"}
          </Button>
        ) : null}
      </div>
      {position && browsing ? <p className="note">棋盘正停在走完的这一步。对话仍是选出的关键局面。</p> : null}
      {!position ? (
        <div className="movelist">
          {read.moves.map((move, index) => (
            <button
              key={`${move.san}-${String(index)}`}
              type="button"
              className={boardPly === index + 1 ? "move on" : "move"}
              onClick={() => setBoardPly(index + 1)}
            >
              {move.san}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function arrowsFor(position: Position, taughtSan: string | null, read: GameRead): BoardArrow[] {
  const arrows: BoardArrow[] = [];
  const played = movePlayedAt(read, position.ply);
  if (played && played.san !== taughtSan) arrows.push({ from: played.from, to: played.to, tone: "played" });
  if (taughtSan) {
    const located = locateSan(fenAt(read, position.ply), taughtSan);
    if (located) arrows.push({ from: located.from, to: located.to, tone: "taught" });
  }
  return arrows;
}
