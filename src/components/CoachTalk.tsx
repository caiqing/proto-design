import { useEffect, useMemo, useRef, useState } from "react";
import { ModelSuggest } from "./ModelSuggest";
import { arrivalAt, describeChoice, fenAt, legalSans, locateSan, movePlayedAt, readPgn, type GameRead } from "../domain/chess";
import { modelSuggestEnabled } from "../domain/flags";
import { ageBandLabel, characterLabel, characters, phaseLabel, phases, tendencyLabel, verdictLabel } from "../domain/labels";
import { requestCoachModel, type ModelCitation } from "../domain/modelClient";
import {
  addableSkillOptions,
  coreMarkCount,
  ensureMark,
  importPgn,
  setComment,
  setFocus,
  setLessonPosition,
  setMarkEvidence,
  setMarkStance,
  setTaught,
  setThinkingNote,
  setThinkingOn,
  setTimeNote,
  setTimeOn,
  toggleMark,
  updateLesson,
} from "../domain/state";
import {
  alternateLines,
  canTeach,
  engineColumn,
  gameIntro,
  playedLine,
  prepareOpening,
  reviewOpening,
  reviewRawOpening,
  rawWaiting,
  sameMove,
  suitableColumn,
  suitableFrame,
  taughtLine,
} from "../domain/talk";
import type { LessonState, Position, TaughtChoice } from "../domain/types";
import type { CoachCandidate, CoachGeneration } from "../../shared/modelOutput.ts";
import { useCoach } from "../state/store";
import type { BoardArrow } from "./Board";
import { Board } from "./Board";
import { CitationNotes } from "./Citations";
import { SkillChart } from "./SkillChart";
import { Button, Field } from "./ui";

type StageName =
  | "student"
  | "game"
  | "raw"
  | "positions"
  | "position"
  | "teach"
  | "comment"
  | "skills"
  | "chart";

type Turn = { id: number; role: "system" | "coach"; text: string; tone?: "error" };

type ModelView = {
  generation: CoachGeneration;
  warnings: string[];
  citations: ModelCitation[];
};

function modelKey(gameId: string, kind: "position" | "milestones", positionId: string | undefined, ply: number): string {
  if (kind === "milestones") return `${gameId}:milestones:${String(ply)}`;
  if (positionId) return `${gameId}:${positionId}`;
  return `${gameId}:ply:${String(ply)}`;
}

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
    seededGame?.positions.find((item) => item.id === (positionId || seededLesson?.positionId)) ??
    seededGame?.positions[0];
  const opening =
    mode === "prepare"
      ? prepareOpening
      : seededGame && !seededGame.precomputed
        ? reviewRawOpening(seededStudent?.name ?? "学员", seededGame.title)
        : reviewOpening(
            seededStudent?.name ?? "学员",
            seededGame?.title ?? "这盘棋",
            seededPosition?.title ?? "当前局面",
          );

  const [pickedStudentId, setPickedStudentId] = useState(studentId);
  const [pickedGameId, setPickedGameId] = useState(gameId);
  const [stageName, setStageName] = useState<StageName>(() => {
    if (mode === "prepare") return "student";
    if (seededGame?.precomputed) return "position";
    return "raw";
  });
  const [activePositionId, setActivePositionId] = useState(positionId || seededPosition?.id || "");
  const [turns, setTurns] = useState<Turn[]>(() => [{ id: 0, role: "system", text: opening }]);
  const [pgn, setPgn] = useState("");
  const [pgnError, setPgnError] = useState("");
  const [boardPly, setBoardPly] = useState(seededPosition?.ply ?? 0);
  const [flipped, setFlipped] = useState(false);
  const [modelBusy, setModelBusy] = useState(false);
  const [modelError, setModelError] = useState("");
  const [modelErrorKey, setModelErrorKey] = useState("");
  const [modelViews, setModelViews] = useState<Record<string, ModelView>>({});
  const nextId = useRef(1);
  const seenPosition = useRef(positionId || seededPosition?.id || "");
  const logRef = useRef<HTMLDivElement>(null);

  const activeStudentId = mode === "review" ? studentId : pickedStudentId;
  const activeGameId = mode === "review" ? gameId : pickedGameId;
  const student = state.students.find((item) => item.id === activeStudentId);
  const game = state.games.find((item) => item.id === activeGameId && item.studentId === activeStudentId);
  const lesson = game ? state.lessons[game.id] : undefined;
  const position = game?.positions.find((item) => item.id === activePositionId);
  const pgnText = game?.pgn ?? "";
  const read = useMemo(() => (pgnText ? readPgn(pgnText) : null), [pgnText]);
  const legal = position && read && read.ok ? legalSans(read, position.ply) : [];
  const choice: TaughtChoice = position && lesson ? (lesson.taught[position.id] ?? { mode: "none" }) : { mode: "none" };
  const teach = position ? describeChoice(position, choice, legal) : null;

  useEffect(() => {
    setBoardPly(position ? position.ply : 0);
  }, [game?.id, position?.id, position?.ply]);

  useEffect(() => {
    const node = logRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [turns]);

  useEffect(() => {
    if (mode !== "review" || !positionId) return;
    if (seenPosition.current === positionId) return;
    seenPosition.current = positionId;
    setActivePositionId(positionId);
    const currentGame = state.games.find((item) => item.id === gameId);
    const next = currentGame?.positions.find((item) => item.id === positionId);
    if (!next) return;
    setTurns((items) => [
      ...items,
      {
        id: nextId.current++,
        role: "system",
        text: `决定区换到「${next.title}」。对话跟着这个局面，草稿仍是同一份。`,
      },
    ]);
    setStageName((stage) => {
      if ((stage === "teach" || stage === "comment") && !canTeach(next)) return "position";
      return stage;
    });
  }, [mode, positionId, gameId, state.games]);

  function push(role: Turn["role"], text: string, tone?: Turn["tone"]) {
    setTurns((items) => [...items, { id: nextId.current++, role, text, tone }]);
  }

  async function askModel(kind: "position" | "milestones") {
    if (!student || !game || modelBusy) return;
    const ply = kind === "position" ? (position?.ply ?? boardPly) : boardPly;
    const key = modelKey(game.id, kind, position?.id, ply);
    setModelBusy(true);
    setModelError("");
    setModelErrorKey(key);
    push("coach", kind === "milestones" ? "请模型标出少量关键局面。" : "请模型写这个局面的建议。");
    const result = await requestCoachModel({
      kind,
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
      setModelError(result.error);
      push("system", result.error, "error");
      return;
    }
    setModelViews((current) => ({
      ...current,
      [key]: { generation: result.generation, warnings: result.warnings, citations: result.citations },
    }));
    push("system", result.generation.dialogue);
    for (const warning of result.warnings) push("system", warning);
  }

  function adoptGenerated(candidate: CoachCandidate) {
    if (!position || !lesson) return;
    const known = position.candidates.some((item) => item.san === candidate.san);
    if (known) {
      commit((current) => setTaught(current, position.id, { mode: "candidate", san: candidate.san }));
    } else {
      commit((current) =>
        setTaught(current, position.id, { mode: "custom", san: candidate.san, character: candidate.character }),
      );
    }
    push("coach", `这节先按 ${candidate.gloss}（${candidate.san}）来教。`);
    push("system", "已写入同一份草稿。可以改成建议之外的着法，也可以这节不指定。");
  }

  function commitOn(targetGameId: string, recipe: (lesson: LessonState) => LessonState) {
    setState((current) => {
      const currentLesson = current.lessons[targetGameId];
      if (!currentLesson) return current;
      return updateLesson(current, targetGameId, recipe(currentLesson));
    });
  }

  function commit(recipe: (lesson: LessonState) => LessonState) {
    if (!game) return;
    commitOn(game.id, recipe);
  }

  function chooseStudent(id: string) {
    const next = state.students.find((item) => item.id === id);
    if (!next) return;
    setPickedStudentId(id);
    setPickedGameId("");
    setStageName("game");
    push("coach", `${next.name}，样例。`);
    push("system", `${next.name}，样例。${next.ratingLabel}。当前训练目标：${next.goal}。选一盘已有电子谱，或贴上 PGN。`);
  }

  function chooseGame(id: string) {
    const chosen = state.games.find((item) => item.id === id && item.studentId === activeStudentId);
    if (!chosen) return;
    setPickedGameId(id);
    setPgnError("");
    if (!chosen.precomputed) {
      setStageName("raw");
      push("coach", `看「${chosen.title}」。`);
      push("system", rawWaiting);
      return;
    }
    const chosenLesson = state.lessons[id];
    const nextPosition = chosenLesson?.positionId || chosen.positions[0]?.id || "";
    setActivePositionId(nextPosition);
    setStageName("positions");
    push("coach", `看「${chosen.title}」，样例。`);
    push("system", gameIntro(chosen, chosenLesson?.focus ?? chosen.initialFocus));
  }

  function pastePgn() {
    if (!student) return;
    const result = importPgn(state, student.id, pgn);
    if (!result.ok) {
      setPgnError(result.error);
      push("system", result.error);
      return;
    }
    setPgnError("");
    setPgn("");
    setState(result.state);
    setPickedGameId(result.gameId);
    setStageName("raw");
    push("coach", "贴上一盘 PGN。");
    push("system", rawWaiting);
  }

  function openPosition(targetGameId: string, nextPositionId: string) {
    const target = state.games.find((item) => item.id === targetGameId);
    const next = target?.positions.find((item) => item.id === nextPositionId);
    if (!target || !next) return;
    if (mode === "review" && targetGameId !== gameId) {
      push("system", `这一格在「${target.title}」。这边对话仍停在当前这盘，草稿没有换局。`);
      return;
    }
    if (mode === "review") seenPosition.current = nextPositionId;
    if (mode === "prepare") setPickedGameId(targetGameId);
    setActivePositionId(nextPositionId);
    setStageName("position");
    commitOn(targetGameId, (current) => setLessonPosition(current, nextPositionId));
    push("coach", `看局面「${next.title}」。`);
    push("system", "引擎更偏爱的和更适合这个孩子的分开写在下面。棋盘用的是工作台这套，不另做一套。");
  }

  function pickCandidate(san: string) {
    if (!position) return;
    const candidate = position.candidates.find((item) => item.san === san);
    commit((current) => setTaught(current, position.id, { mode: "candidate", san }));
    push("coach", `这节教${candidate?.gloss ?? san}（${san}）。`);
    push("system", "已写入草稿。决定区里「这节教的着法」会停在同一步。可以改评语，也可以再改成建议之外的着法。");
  }

  function beginCustom() {
    if (!position) return;
    const san = choice.mode === "custom" ? choice.san : "";
    const character = choice.mode === "custom" ? choice.character : "solid";
    commit((current) => setTaught(current, position.id, { mode: "custom", san, character }));
    push("coach", "改写成建议之外的着法。");
    push("system", "可以写下建议里没有的合法着法。不限于上面几步，也可以这节先不指定。");
  }

  function confirmCustom() {
    if (!position || choice.mode !== "custom") return;
    const san = choice.san.trim();
    if (!san || !legal.includes(san)) return;
    const outside = !position.candidates.some((item) => item.san === san);
    push("coach", `这节改教 ${san}。`);
    push(
      "system",
      outside ? "这步不在系统建议里，草稿按你写的着法。" : "这步也在建议里，按你写下的为准，不是只能单选。",
    );
  }

  function pickNone() {
    if (!position) return;
    commit((current) => setTaught(current, position.id, { mode: "none" }));
    push("coach", "这节不指定着法。");
    push("system", "草稿里这节先不指定着法。系统建议还留着，没有变成必须选的一项。");
  }

  function keepComment() {
    if (!position || !lesson) return;
    const text = (lesson.comments[position.id] ?? "").trim();
    push("coach", text ? `评语：${text}` : "这节先不写评语。");
    push("system", "评语已在草稿里。可以给技能打标记。");
    setStageName("skills");
  }

  const boardOn =
    showBoard &&
    Boolean(game && read && read.ok) &&
    stageName !== "student" &&
    stageName !== "game" &&
    stageName !== "skills" &&
    stageName !== "chart";

  return (
    <div className={boardOn ? "talk-with-board" : "talk-solo"}>
      {boardOn && game && read && read.ok ? (
        <TalkBoard
          gameColor={game.childColor}
          read={read}
          position={position}
          taughtSan={teach?.legal ? teach.san : null}
          boardPly={boardPly}
          setBoardPly={setBoardPly}
          flipped={flipped}
          setFlipped={setFlipped}
        />
      ) : null}
      <div className="talk-column">
        <div className="talk" data-talk-mode={mode} data-talk-stage={stageName} aria-label="教练对话">
          <div className="talk-log" ref={logRef}>
            {turns.map((turn) => (
              <article
                key={turn.id}
                className={turn.tone === "error" ? "bubble error" : turn.role === "coach" ? "bubble coach" : "bubble"}
                data-tone={turn.tone ?? turn.role}
              >
                <p className="speaker">{turn.tone === "error" ? "没有生成" : turn.role === "coach" ? "教练" : "系统建议"}</p>
                {turn.text.split("\n").map((line, index) => (
                  <p key={`${String(turn.id)}-${String(index)}`}>{line}</p>
                ))}
              </article>
            ))}
          </div>
          <div className="talk-now">
            {renderAsk()}
          </div>
        </div>
      </div>
    </div>
  );

  function renderAsk() {
    switch (stageName) {
      case "student":
        return (
          <>
            <h2>选定样例学员</h2>
            <div className="picks">
              {state.students.map((item) => (
                <button key={item.id} type="button" className="pick" onClick={() => chooseStudent(item.id)}>
                  <span className="who">
                    <span className="name">{item.name}</span>
                    <span className="sample">样例</span>
                  </span>
                  <span>{item.ratingLabel}</span>
                </button>
              ))}
            </div>
          </>
        );
      case "game":
        return (
          <>
            <h2>选一盘电子谱</h2>
            {student ? <p>现在是{student.name}，样例。可以选已有的谱，也可以贴 PGN。</p> : null}
            <div className="picks">
              {state.games
                .filter((item) => item.studentId === activeStudentId)
                .map((item) => (
                  <button key={item.id} type="button" className="pick" onClick={() => chooseGame(item.id)}>
                    <span className="who">
                      <span className="name">{item.title}</span>
                      <span className="sample">{item.precomputed ? "样例" : "待补充"}</span>
                    </span>
                    <span>
                      {item.dateLabel}，对 {item.opponent}
                    </span>
                  </button>
                ))}
            </div>
            <Field label="或贴上 PGN" hint="没有预先准备的局面时，只显示棋盘和着法，并标明待教练补充。">
              <textarea
                rows={5}
                value={pgn}
                placeholder="把 PGN 贴在这里"
                aria-label="贴上 PGN"
                onChange={(event) => setPgn(event.target.value)}
              />
            </Field>
            <div className="actions">
              <Button onClick={pastePgn} disabled={!pgn.trim()}>
                导入这盘谱
              </Button>
              <Button kind="quiet" onClick={() => setStageName("student")}>
                换一名学员
              </Button>
            </div>
            {pgnError ? <p className="warn">{pgnError}</p> : null}
          </>
        );
      case "raw":
        return (
          <>
            <h2>{game?.title ?? "这盘谱"}</h2>
            <p className="note">{rawWaiting}</p>
            {mode === "review" ? <p>左边棋盘可以翻着法。技能跟踪图仍可看这名学员已经记下的标记。</p> : null}
            {modelSuggestEnabled && game ? (
              <>
                <ModelSuggest
                  busy={modelBusy}
                  error={modelErrorKey === modelKey(game.id, "position", undefined, boardPly) ? modelError : ""}
                  generation={modelViews[modelKey(game.id, "position", undefined, boardPly)]?.generation ?? null}
                  warnings={modelViews[modelKey(game.id, "position", undefined, boardPly)]?.warnings ?? []}
                  citations={modelViews[modelKey(game.id, "position", undefined, boardPly)]?.citations ?? []}
                  askLabel="请模型按当前局面写建议"
                  sampleStillThere={false}
                  onAsk={() => void askModel("position")}
                  onAdopt={null}
                />
                <ModelSuggest
                  busy={modelBusy}
                  error={modelErrorKey === modelKey(game.id, "milestones", undefined, boardPly) ? modelError : ""}
                  generation={modelViews[modelKey(game.id, "milestones", undefined, boardPly)]?.generation ?? null}
                  warnings={modelViews[modelKey(game.id, "milestones", undefined, boardPly)]?.warnings ?? []}
                  citations={modelViews[modelKey(game.id, "milestones", undefined, boardPly)]?.citations ?? []}
                  askLabel="请模型标出少量关键局面"
                  sampleStillThere={false}
                  onAsk={() => void askModel("milestones")}
                  onAdopt={null}
                />
              </>
            ) : null}
            <div className="choice-row">
              {student ? (
                <Button kind="quiet" onClick={() => setStageName("chart")}>
                  看技能跟踪图
                </Button>
              ) : null}
              {mode === "prepare" ? (
                <Button kind="quiet" onClick={() => setStageName("game")}>
                  换一盘已有电子谱
                </Button>
              ) : null}
            </div>
          </>
        );
      case "positions":
        return game && lesson ? (
          <>
            <h2>关键局面</h2>
            <p>
              {game.title}，样例。系统标出 {String(game.positions.length)} 个。这节主讲可以改，另外两段只补充。
            </p>
            <div className="choice-row" role="group" aria-label="这节主讲">
              {phases.map((phase) => (
                <Button
                  key={phase}
                  kind={lesson.focus === phase ? "primary" : "quiet"}
                  onClick={() => {
                    if (lesson.focus === phase) return;
                    commit((current) => setFocus(current, phase));
                    push("coach", `这节主讲${phaseLabel(phase)}。`);
                    push("system", "另外两段只补充。草稿里的「这节主讲」已一起改。");
                  }}
                >
                  主讲{phaseLabel(phase)}
                </Button>
              ))}
            </div>
            <div className="picks">
              {game.positions.map((item) => (
                <button key={item.id} type="button" className="pick" onClick={() => openPosition(game.id, item.id)}>
                  <span className="who">
                    <span className="name">{item.title}</span>
                    <span className="sample">{item.phase === lesson.focus ? "主讲" : "补充"}</span>
                  </span>
                  <span>
                    {phaseLabel(item.phase)}
                    {item.verdict.kind === "contrast"
                      ? "，对照"
                      : `，${String(item.candidates.length)} 个候选着`}
                  </span>
                </button>
              ))}
            </div>
            <Jump stageName={stageName} setStageName={setStageName} canMove={Boolean(position && canTeach(position))} />
          </>
        ) : (
          <p>这盘还没有关键局面。</p>
        );
      case "position":
        return position && lesson && student && game ? (
          <>
            <DraftStrip position={position} choice={choice} legal={legal} comment={lesson.comments[position.id] ?? ""} />
            <PositionBrief position={position} goal={student.goal} goalCitationIds={student.goalCitationIds} />
            {modelSuggestEnabled ? (
              <ModelSuggest
                busy={modelBusy}
                error={modelErrorKey === modelKey(game.id, "position", position.id, position.ply) ? modelError : ""}
                generation={modelViews[modelKey(game.id, "position", position.id, position.ply)]?.generation ?? null}
                warnings={modelViews[modelKey(game.id, "position", position.id, position.ply)]?.warnings ?? []}
                citations={modelViews[modelKey(game.id, "position", position.id, position.ply)]?.citations ?? []}
                askLabel="请模型写这个局面的建议"
                sampleStillThere
                onAsk={() => void askModel("position")}
                onAdopt={adoptGenerated}
                onSkills={() => setStageName("skills")}
              />
            ) : null}
            <div className="choice-row">
              {canTeach(position) ? (
                <Button onClick={() => setStageName("teach")}>确认或改写要教的着法</Button>
              ) : null}
              {canTeach(position) ? (
                <Button kind="quiet" onClick={() => setStageName("comment")}>
                  改评语
                </Button>
              ) : null}
              <Button kind="quiet" onClick={() => setStageName("positions")}>
                其他关键局面
              </Button>
            </div>
            <ChildNote studentId={student.id} gameId={game.id} />
            <Jump stageName={stageName} setStageName={setStageName} canMove={canTeach(position)} />
          </>
        ) : (
          <p>先选定一个局面。</p>
        );
      case "teach":
        return position && lesson && canTeach(position) ? (
          <>
            <h2>这节教的着法</h2>
            <DraftStrip position={position} choice={choice} legal={legal} comment={lesson.comments[position.id] ?? ""} />
            <p>可以沿用建议，也可以改写成建议之外的合法着法，或这节不指定。系统建议不能限制你只能单选。</p>
            <div className="choice-row">
              {position.candidates.map((candidate) => (
                <Button
                  key={candidate.san}
                  kind={choice.mode === "candidate" && choice.san === candidate.san ? "primary" : "quiet"}
                  onClick={() => pickCandidate(candidate.san)}
                >
                  {candidate.gloss}（{candidate.san}）
                  {candidate.engine ? "，引擎更偏爱" : ""}
                  {candidate.suitable ? "，更适合这个孩子" : ""}
                </Button>
              ))}
              <Button kind={choice.mode === "custom" ? "primary" : "quiet"} onClick={beginCustom}>
                改写成其他着法
              </Button>
              <Button kind={choice.mode === "none" ? "primary" : "quiet"} onClick={pickNone}>
                这节不指定着法
              </Button>
            </div>
            {choice.mode === "custom" ? (
              <div className="custom">
                <Field label="其他着法" hint="须是这个局面走得了的记谱。">
                  <input
                    aria-label="其他着法"
                    value={choice.san}
                    placeholder="不限于上面几步"
                    list={`talk-legal-${position.id}`}
                    onChange={(event) => {
                      const san = event.target.value;
                      commit((current) =>
                        setTaught(current, position.id, { mode: "custom", san, character: choice.character }),
                      );
                    }}
                  />
                </Field>
                <datalist id={`talk-legal-${position.id}`}>
                  {legal.map((san) => (
                    <option key={san} value={san} />
                  ))}
                </datalist>
                <div className="characters">
                  {characters.map((character) => (
                    <label key={character}>
                      <input
                        type="radio"
                        name={`talk-character-${position.id}`}
                        checked={choice.character === character}
                        onChange={() =>
                          commit((current) =>
                            setTaught(current, position.id, {
                              mode: "custom",
                              san: choice.san,
                              character,
                            }),
                          )
                        }
                      />
                      {characterLabel(character)}
                    </label>
                  ))}
                </div>
                {choice.san.trim() && !legal.includes(choice.san.trim()) ? (
                  <p className="warn">这步在当前局面走不了。</p>
                ) : null}
                <div className="actions">
                  <Button onClick={confirmCustom} disabled={!choice.san.trim() || !legal.includes(choice.san.trim())}>
                    就用这步
                  </Button>
                </div>
              </div>
            ) : null}
            <div className="actions">
              <Button kind="quiet" onClick={() => setStageName("comment")}>
                接着写评语
              </Button>
            </div>
            <Jump stageName={stageName} setStageName={setStageName} canMove />
          </>
        ) : (
          <p>这个局面不指定着法。</p>
        );
      case "comment":
        return position && lesson && canTeach(position) ? (
          <>
            <h2>评语</h2>
            <DraftStrip position={position} choice={choice} legal={legal} comment={lesson.comments[position.id] ?? ""} />
            <p>改写会直接进草稿。决定区里的评语是同一句。</p>
            <Field label="评语，可改写">
              <textarea
                rows={4}
                aria-label="评语"
                value={lesson.comments[position.id] ?? ""}
                onChange={(event) => {
                  const text = event.target.value;
                  commit((current) => setComment(current, position.id, text));
                }}
              />
            </Field>
            <div className="actions">
              <Button onClick={keepComment}>评语就用现在这句</Button>
            </div>
            <Jump stageName={stageName} setStageName={setStageName} canMove />
          </>
        ) : (
          <p>这个局面不写课上的评语。</p>
        );
      case "skills":
        return lesson && game && position ? (
          <SkillsAsk
            lesson={lesson}
            position={position}
            endgames={game.endgames}
            thinkingCitationIds={game.thinking.citationIds}
            commit={commit}
            push={push}
            setStageName={setStageName}
          />
        ) : (
          <p>先选定一盘有草稿的棋，再打技能标记。</p>
        );
      case "chart":
        return student ? (
          <>
            <h2>{student.name}的技能跟踪</h2>
            <p>样例。格子里是教学约定的说法，不是引擎评估。约定分不能拿来算亏了几分。</p>
            <p className="quiet">
              约定分：
              {state.conventions.stances.map((stance) => `${stance.label} ${String(stance.points)}`).join("，")}。
            </p>
            <SkillChart
              studentId={student.id}
              onOpenCell={(targetGameId, targetPositionId) => openPosition(targetGameId, targetPositionId)}
            />
            <Jump
              stageName={stageName}
              setStageName={setStageName}
              canMove={Boolean(position && canTeach(position) && game?.precomputed)}
            />
            {mode === "prepare" && !game?.precomputed ? (
              <Button kind="quiet" onClick={() => setStageName(game ? "raw" : "game")}>
                返回这盘谱
              </Button>
            ) : null}
          </>
        ) : (
          <p>先选定学员。</p>
        );
      default: {
        const neverStage: never = stageName;
        return neverStage;
      }
    }
  }
}

function PositionBrief({
  position,
  goal,
  goalCitationIds,
}: {
  position: Position;
  goal: string;
  goalCitationIds?: string[];
}) {
  const engine = engineColumn(position);
  const suitable = suitableColumn(position);
  const alternates = alternateLines(position);
  return (
    <>
      <h2>{position.title}</h2>
      <p>
        <span className="quiet">{phaseLabel(position.phase)} · </span>
        {verdictLabel(position.verdict)}
      </p>
      <p>{position.levelNote}</p>
      <p>{playedLine(position)}</p>
      {canTeach(position) ? (
        <>
          <div className="pair">
            <section>
              <h2>引擎更偏爱的</h2>
              {engine ? (
                <>
                  <p className="move-name">
                    {engine.gloss}（{engine.san}）
                  </p>
                  <p>{characterLabel(engine.character)}</p>
                  {engine.reason ? <p>{engine.reason}</p> : null}
                </>
              ) : (
                <p>这一栏没有单独的着法。</p>
              )}
            </section>
            <section>
              <h2>更适合这个孩子的</h2>
              <p className="quiet">{suitableFrame}</p>
              {suitable ? (
                <>
                  <p className="move-name">
                    {suitable.gloss}（{suitable.san}）
                  </p>
                  <p>{characterLabel(suitable.character)}</p>
                  {suitable.reason ? <p>{suitable.reason}</p> : null}
                  <CitationNotes ids={suitable.citationIds} />
                </>
              ) : (
                <p>这一栏没有单独的着法。</p>
              )}
              {goal ? (
                <p>
                  <strong>当前训练目标。</strong>
                  {goal}
                </p>
              ) : null}
              <CitationNotes ids={goalCitationIds} />
            </section>
          </div>
          {sameMove(position) ? <p className="quiet">同一步。上面是引擎的理由，下面是适合这个孩子的理由。</p> : null}
          {alternates.length > 0 ? (
            <div className="alternates">
              <h2>另外可以对照的着法</h2>
              {alternates.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <p className="note">这是对照，不讲成课，这里不指定着法。</p>
      )}
    </>
  );
}

function DraftStrip({
  position,
  choice,
  legal,
  comment,
}: {
  position: Position;
  choice: TaughtChoice;
  legal: string[];
  comment: string;
}) {
  return (
    <div className="draft-strip" data-sync="draft">
      <p className="move-name" data-sync="taught">
        {taughtLine(position, choice, legal)}
      </p>
      <p data-sync="comment">评语：{comment.trim() ? comment : "还没写。"}</p>
    </div>
  );
}

function ChildNote({ studentId, gameId }: { studentId: string; gameId: string }) {
  return (
    <p className="quiet">
      给孩子看的内容不在这段对话里完成。{" "}
      <a href={`#/students/${studentId}/games/${gameId}/preview`}>打开现有预览页</a>
    </p>
  );
}

function Jump({
  stageName,
  setStageName,
  canMove,
}: {
  stageName: StageName;
  setStageName: (stage: StageName) => void;
  canMove: boolean;
}) {
  const items: { id: StageName; label: string }[] = [
    { id: "positions", label: "关键局面" },
    ...(canMove
      ? [
          { id: "teach" as const, label: "要教的着法" },
          { id: "comment" as const, label: "评语" },
        ]
      : []),
    { id: "skills", label: "技能标记" },
    { id: "chart", label: "技能跟踪图" },
  ];
  return (
    <div className="choice-row jump-row" aria-label="在对话里继续">
      {items.map((item) => (
        <Button key={item.id} kind={stageName === item.id ? "primary" : "quiet"} onClick={() => setStageName(item.id)}>
          {item.label}
        </Button>
      ))}
    </div>
  );
}

function SkillsAsk({
  lesson,
  position,
  endgames,
  thinkingCitationIds,
  commit,
  push,
  setStageName,
}: {
  lesson: LessonState;
  position: Position;
  endgames: { id: string; label: string }[];
  thinkingCitationIds?: string[];
  commit: (recipe: (lesson: LessonState) => LessonState) => void;
  push: (role: Turn["role"], text: string) => void;
  setStageName: (stage: StageName) => void;
}) {
  const { state } = useCoach();
  const count = coreMarkCount(lesson);
  const addable = addableSkillOptions(endgames, state.conventions.themes).filter(
    (item) => !lesson.marks.some((mark) => mark.skillId === item.skillId),
  );
  return (
    <>
      <h2>技能标记</h2>
      <p>
        给这节打标记。已标 {String(count)} 项核心，通常一节 2 到 3 项。时限意识另计。约定分只属于技能标记，和引擎偏好无关。
      </p>
      {lesson.marks.map((mark) => (
        <div key={`${mark.skillId}-${mark.positionId}`} className="mark">
          <Button
            kind={mark.on ? "primary" : "quiet"}
            pressed={mark.on}
            onClick={() => {
              commit((current) => toggleMark(current, mark.skillId, mark.positionId));
              push("coach", mark.on ? `这节先不标${mark.label}。` : `标上${mark.label}。`);
            }}
          >
            {mark.on ? "已标" : "未标"} {mark.label}
          </Button>
          <label className="field">
            <span>{mark.label}的约定</span>
            <select
              aria-label={`${mark.label}的约定`}
              value={mark.stanceId}
              onChange={(event) => {
                const stanceId = event.target.value;
                const stance = state.conventions.stances.find((item) => item.id === stanceId);
                commit((current) => setMarkStance(current, mark.skillId, mark.positionId, stanceId));
                push("coach", `${mark.label}记为${stance?.label ?? "这一档"}。`);
              }}
            >
              {state.conventions.stances.map((stance) => (
                <option key={stance.id} value={stance.id}>
                  {stance.label}，约定分 {String(stance.points)}
                </option>
              ))}
            </select>
          </label>
          <Field label={`${mark.label}的证据`} hint="有证据才会进跟踪图。">
            <textarea
              rows={2}
              aria-label={`${mark.label}的证据`}
              value={mark.evidence}
              onChange={(event) => {
                const evidence = event.target.value;
                commit((current) => setMarkEvidence(current, mark.skillId, mark.positionId, evidence));
              }}
            />
          </Field>
          <CitationNotes ids={mark.citationIds} />
        </div>
      ))}
      {addable.length > 0 ? (
        <Field label="另加一项" hint="新加的一项要写上这盘里的证据，才会进跟踪图。">
          <select
            aria-label="另加一项技能"
            value=""
            onChange={(event) => {
              const skillId = event.target.value;
              if (!skillId) return;
              const option = addable.find((item) => item.skillId === skillId);
              if (!option) return;
              commit((current) =>
                ensureMark(current, {
                  skillId,
                  label: option.label,
                  stanceId: state.conventions.stances[2]?.id ?? "practice",
                  evidence: "",
                  positionId: position.id,
                  core: option.core,
                  on: true,
                }),
              );
              push("coach", `加上${option.label}。`);
              push("system", "写上这盘里的证据，才会进跟踪图。");
            }}
          >
            <option value="">选择技能</option>
            {addable.map((item) => (
              <option key={item.skillId} value={item.skillId}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <label className="checkline">
        <input
          type="checkbox"
          checked={lesson.thinkingOn}
          onChange={(event) => {
            const on = event.target.checked;
            commit((current) => setThinkingOn(current, on));
            push("coach", on ? "记下思考过程。" : "这节先不记思考过程。");
          }}
        />
        记下思考过程。由教练标，系统不自动判断。
      </label>
      {lesson.thinkingOn ? (
        <>
          <textarea
            rows={2}
            aria-label="思考过程"
            value={lesson.thinkingNote}
            onChange={(event) => {
              const note = event.target.value;
              commit((current) => setThinkingNote(current, note));
            }}
          />
          <CitationNotes ids={thinkingCitationIds} />
        </>
      ) : null}
      <label className="checkline">
        <input
          type="checkbox"
          checked={lesson.timeOn}
          onChange={(event) => {
            const on = event.target.checked;
            commit((current) => setTimeOn(current, on));
            push("coach", on ? "时限意识记一笔。" : "这节先不记时限意识。");
          }}
        />
        时限意识可以记一笔，不是这节的核心。
      </label>
      {lesson.timeOn ? (
        <textarea
          rows={2}
          aria-label="时限意识"
          value={lesson.timeNote}
          onChange={(event) => {
            const note = event.target.value;
            commit((current) => setTimeNote(current, note));
          }}
        />
      ) : null}
      <div className="actions">
        <Button onClick={() => setStageName("chart")}>看技能跟踪图</Button>
      </div>
      <Jump stageName="skills" setStageName={setStageName} canMove={canTeach(position)} />
    </>
  );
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
    <div>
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
  if (played && played.san !== taughtSan) {
    arrows.push({ from: played.from, to: played.to, tone: "played" });
  }
  if (taughtSan) {
    const located = locateSan(fenAt(read, position.ply), taughtSan);
    if (located) arrows.push({ from: located.from, to: located.to, tone: "taught" });
  }
  return arrows;
}
