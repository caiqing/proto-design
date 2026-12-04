import { useEffect, useMemo, useState } from "react";
import { Board, type BoardArrow } from "../components/Board";
import { Button } from "../components/ui";
import { formatCitation, resolveCitations } from "../data/library";
import { describeChoice, fenAt, legalSans, locateSan, movePlayedAt, readPgn, arrivalAt } from "../domain/chess";
import { characterLabel, phaseLabel, phases, verdictLabel } from "../domain/labels";
import { updateLesson } from "../domain/state";
import type { Color, LessonState, MoveCharacter, Phase, Position } from "../domain/types";
import { useCoach } from "../state/store";

export function Review({ studentId, gameId }: { studentId: string; gameId: string }) {
  const { state } = useCoach();
  const student = state.students.find((item) => item.id === studentId);
  const game = state.games.find((item) => item.id === gameId && item.studentId === studentId);
  const read = useMemo(() => (game ? readPgn(game.pgn) : null), [game]);
  if (!student || !game) return <p>没有这盘棋。</p>;
  if (!read || !read.ok) return <p>{read && !read.ok ? read.error : "这盘谱读不下来。"}</p>;
  if (!game.precomputed) {
    return <RawReview studentId={student.id} gameId={game.id} />;
  }
  const lesson = state.lessons[game.id];
  if (!lesson) return <p>这盘样例还没有草稿。</p>;
  return <Draft studentId={student.id} gameId={game.id} />;
}

function Draft({ studentId, gameId }: { studentId: string; gameId: string }) {
  const { state, setState } = useCoach();
  const student = state.students.find((item) => item.id === studentId);
  const game = state.games.find((item) => item.id === gameId);
  const lesson = game ? state.lessons[game.id] : undefined;
  const read = useMemo(() => (game ? readPgn(game.pgn) : null), [game]);
  const position = game?.positions.find((item) => item.id === lesson?.positionId) ?? game?.positions[0];
  const [boardPly, setBoardPly] = useState(position?.ply ?? 0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    setBoardPly(position?.ply ?? 0);
  }, [position?.id, position?.ply]);

  if (!student || !game || !lesson || !position || !read || !read.ok) return <p>这盘草稿不完整。</p>;
  const currentGame = game;

  const legal = legalSans(read, position.ply);
  const choice = lesson.taught[position.id] ?? { mode: "none" as const };
  const teach = describeChoice(position, choice, legal);
  const sameMove = position.candidates.find((candidate) => candidate.engine && candidate.suitable);
  const engineMove = position.candidates.find((candidate) => candidate.engine);
  const suitableMove = position.candidates.find((candidate) => candidate.suitable);
  const alternates = position.candidates.filter((candidate) => !candidate.engine && !candidate.suitable);
  const orientation: Color = flipped ? (game.childColor === "w" ? "b" : "w") : game.childColor;
  const browsing = boardPly !== position.ply;
  const arrows: BoardArrow[] = browsing ? [] : arrowsFor(position, teach.legal ? teach.san : null, read);
  const arrival = arrivalAt(read, boardPly);
  const coreCount = lesson.marks.filter((mark) => mark.on && mark.core).length + (lesson.thinkingOn ? 1 : 0);
  const addable = addableSkills(game.endgames, state.conventions.themes);

  function patch(next: LessonState) {
    setState(updateLesson(state, currentGame.id, next));
  }

  return (
    <section data-screen="review">
      <p className="back">
        <a href={`#/students/${student.id}`}>返回档案</a>
      </p>
      <h1>{game.title}</h1>
      <p className="lead">
        {student.name}的复盘草稿。给教练看，不是直接给孩子的完成课。只挑关键局面，不逐步讲完全盘。
      </p>
      <p className="quiet">
        {game.dateLabel}，对 {game.opponent}。{game.resultLabel}。{game.timeControlNote}
      </p>
      {game.sampleNote ? <p className="note">{game.sampleNote}</p> : null}
      <div className="focus-row">
        <label>
          这节主讲
          <select
            value={lesson.focus}
            onChange={(event) => patch({ ...lesson, focus: event.target.value as Phase })}
          >
            {phases.map((phase) => (
              <option key={phase} value={phase}>
                {phaseLabel(phase)}
              </option>
            ))}
          </select>
        </label>
        <p className="quiet">另外两段只补充，避免三套讲法一起上。</p>
      </div>
      <div className="tabs" role="tablist" aria-label="关键局面">
        {game.positions.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === position.id}
            className={item.id === position.id ? "tab on" : "tab"}
            onClick={() => {
              patch({ ...lesson, positionId: item.id });
              setBoardPly(item.ply);
            }}
          >
            {item.title}
            <span>{item.verdict.kind === "contrast" ? "对照" : item.phase === lesson.focus ? "主讲" : "补充"}</span>
          </button>
        ))}
      </div>
      <div className="review-grid">
        <div>
          <Board
            fen={fenAt(read, boardPly)}
            orientation={orientation}
            last={arrival ? { from: arrival.from, to: arrival.to } : null}
            arrows={arrows}
            watch={browsing ? [] : position.watchSquares}
            label={`${position.title}，${phaseLabel(position.phase)}`}
          />
          <div className="actions">
            <Button kind="quiet" onClick={() => setFlipped((value) => !value)}>
              翻转棋盘
            </Button>
            {movePlayedAt(read, position.ply) ? (
              <Button kind="quiet" onClick={() => setBoardPly(browsing ? position.ply : position.ply + 1)}>
                {browsing ? "回到要决定的局面" : "看他实际走完"}
              </Button>
            ) : null}
          </div>
          {browsing ? <p className="note">棋盘正停在全谱的这一步。右边仍是选出的关键局面。</p> : null}
          <details className="score">
            <summary>查看全谱</summary>
            <p className="quiet">全谱只用来翻棋，不逐步讲。</p>
            <div className="movelist">
              {read.moves.map((move, index) => {
                const key = game.positions.find((item) => item.ply === index);
                return (
                  <button
                    key={`${move.san}-${String(index)}`}
                    type="button"
                    className={boardPly === index || boardPly === index + 1 ? "move on" : "move"}
                    onClick={() => {
                      if (key) {
                        patch({ ...lesson, positionId: key.id });
                        setBoardPly(key.ply);
                      } else {
                        setBoardPly(index + 1);
                      }
                    }}
                  >
                    {move.san}
                    {key ? " 关键" : ""}
                  </button>
                );
              })}
            </div>
          </details>
        </div>
        <div className="decision">
          <p className="kicker-free">
            <strong>{position.title}</strong>
            <span className="quiet"> {phaseLabel(position.phase)}</span>
            {position.alsoPhases.map((phase) => (
              <span key={phase} className="quiet">
                {" "}
                / 也沾{phaseLabel(phase)}
              </span>
            ))}
          </p>
          <p className={position.verdict.kind === "mistake" ? "verdict mark" : "verdict"}>{verdictLabel(position.verdict)}</p>
          <p>{position.levelNote}</p>
          {position.crossPhaseNote ? <p className="quiet">{position.crossPhaseNote}</p> : null}
          {position.phase !== lesson.focus && position.verdict.kind !== "contrast" ? (
            <p className="note">这节主讲{phaseLabel(lesson.focus)}。这个局面只补充。</p>
          ) : null}
          <p>
            孩子实际走了 {position.playedGloss}（{position.playedSan}）。{position.playedIdea}
          </p>
          {position.verdict.kind === "contrast" ? null : (
            <>
              <div className="pair">
                <section>
                  <h2>引擎更偏爱的</h2>
                  {engineMove ? (
                    <>
                      <p className="move-name">
                        {engineMove.gloss}（{engineMove.san}）
                      </p>
                      <p>{characterLabel(engineMove.character)}</p>
                      <p>{engineMove.engineReason}</p>
                    </>
                  ) : (
                    <p>这一栏没有单独的着法。</p>
                  )}
                </section>
                <section>
                  <h2>更适合这个孩子的</h2>
                  {suitableMove ? (
                    <>
                      <p className="move-name">
                        {suitableMove.gloss}（{suitableMove.san}）
                      </p>
                      <p>{characterLabel(suitableMove.character)}</p>
                      <p>{suitableMove.suitableReason}</p>
                      <CitationNotes ids={suitableMove.citationIds} />
                    </>
                  ) : (
                    <p>这一栏没有单独的着法。</p>
                  )}
                </section>
              </div>
              {sameMove ? <p className="quiet">同一步。左栏是引擎的理由，右栏是适合这个孩子的理由。</p> : null}
              {alternates.length ? (
                <div className="alternates">
                  <h2>另外可以对照的着法</h2>
                  {alternates.map((candidate) => (
                    <p key={candidate.san}>
                      {candidate.gloss}（{candidate.san}），{characterLabel(candidate.character)}。{candidate.note}
                    </p>
                  ))}
                </div>
              ) : null}
              <fieldset className="choice">
                <legend>这节教的着法</legend>
                {position.candidates.map((candidate) => (
                  <label key={candidate.san}>
                    <input
                      type="radio"
                      name={`taught-${position.id}`}
                      checked={choice.mode === "candidate" && choice.san === candidate.san}
                      onChange={() => patch({ ...lesson, taught: { ...lesson.taught, [position.id]: { mode: "candidate", san: candidate.san } } })}
                    />
                    {candidate.gloss}（{candidate.san}），{characterLabel(candidate.character)}
                    {candidate.engine ? "，引擎更偏爱" : ""}
                    {candidate.suitable ? "，更适合这个孩子" : ""}
                  </label>
                ))}
                <label>
                  <input
                    type="radio"
                    name={`taught-${position.id}`}
                    checked={choice.mode === "custom"}
                    onChange={() =>
                      patch({
                        ...lesson,
                        taught: {
                          ...lesson.taught,
                          [position.id]: { mode: "custom", san: "", character: "solid" },
                        },
                      })
                    }
                  />
                  其他着法，不限于上面几步
                </label>
                {choice.mode === "custom" ? (
                  <div className="custom">
                    <input
                      aria-label="其他着法"
                      value={choice.san}
                      placeholder="例如 a4"
                      list={`legal-${position.id}`}
                      onChange={(event) => {
                        patch({
                          ...lesson,
                          taught: {
                            ...lesson.taught,
                            [position.id]: { mode: "custom", san: event.target.value, character: choice.character },
                          },
                        });
                      }}
                    />
                    <datalist id={`legal-${position.id}`}>
                      {legal.map((san) => (
                        <option key={san} value={san} />
                      ))}
                    </datalist>
                    <div className="characters">
                      {(["solid", "sharp", "simple", "heavy"] as MoveCharacter[]).map((character) => (
                        <label key={character}>
                          <input
                            type="radio"
                            name={`character-${position.id}`}
                            checked={choice.character === character}
                            onChange={() =>
                              patch({
                                ...lesson,
                                taught: {
                                  ...lesson.taught,
                                  [position.id]: { mode: "custom", san: choice.san, character },
                                },
                              })
                            }
                          />
                          {characterLabel(character)}
                        </label>
                      ))}
                    </div>
                    {choice.san.trim() && !legal.includes(choice.san.trim()) ? (
                      <p className="warn">这步在当前局面走不了。</p>
                    ) : null}
                  </div>
                ) : null}
                <label>
                  <input
                    type="radio"
                    name={`taught-${position.id}`}
                    checked={choice.mode === "none"}
                    onChange={() => patch({ ...lesson, taught: { ...lesson.taught, [position.id]: { mode: "none" } } })}
                  />
                  这节不指定着法
                </label>
              </fieldset>
              <label className="field">
                <span>评语，可改写</span>
                <textarea
                  rows={4}
                  value={lesson.comments[position.id] ?? ""}
                  onChange={(event) =>
                    patch({ ...lesson, comments: { ...lesson.comments, [position.id]: event.target.value } })
                  }
                />
              </label>
            </>
          )}
          <div className="actions">
            <a className="btn" href={`#/students/${student.id}/games/${game.id}/preview`}>
              预览给孩子看的内容
            </a>
          </div>
          <div className="skills">
            <h2>这节课的技能标记</h2>
            <p className="quiet">
              下面的约定分只属于技能标记，和上面的引擎偏好无关。已标 {String(coreCount)} 项。通常一节标 2 到 3
              项。时限意识另计。
            </p>
            {lesson.marks.map((mark) => (
              <div key={`${mark.skillId}-${mark.positionId}`} className="mark">
                <label>
                  <input
                    type="checkbox"
                    checked={mark.on}
                    onChange={() =>
                      patch({
                        ...lesson,
                        marks: lesson.marks.map((item) =>
                          item.skillId === mark.skillId && item.positionId === mark.positionId
                            ? { ...item, on: !item.on }
                            : item,
                        ),
                      })
                    }
                  />
                  {mark.label}
                </label>
                <select
                  aria-label={`${mark.label}的约定`}
                  value={mark.stanceId}
                  onChange={(event) =>
                    patch({
                      ...lesson,
                      marks: lesson.marks.map((item) =>
                        item.skillId === mark.skillId && item.positionId === mark.positionId
                          ? { ...item, stanceId: event.target.value }
                          : item,
                      ),
                    })
                  }
                >
                  {state.conventions.stances.map((stance) => (
                    <option key={stance.id} value={stance.id}>
                      {stance.label}，约定分 {String(stance.points)}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  aria-label={`${mark.label}的证据`}
                  value={mark.evidence}
                  onChange={(event) =>
                    patch({
                      ...lesson,
                      marks: lesson.marks.map((item) =>
                        item.skillId === mark.skillId && item.positionId === mark.positionId
                          ? { ...item, evidence: event.target.value }
                          : item,
                      ),
                    })
                  }
                />
                <CitationNotes ids={mark.citationIds} />
              </div>
            ))}
            <label className="field">
              <span>另加一项</span>
              <select
                value=""
                onChange={(event) => {
                  const skillId = event.target.value;
                  if (!skillId) return;
                  const existing = lesson.marks.find((mark) => mark.skillId === skillId);
                  if (existing) {
                    patch({
                      ...lesson,
                      marks: lesson.marks.map((mark) => (mark.skillId === skillId ? { ...mark, on: true } : mark)),
                    });
                    return;
                  }
                  const option = addable.find((item) => item.skillId === skillId);
                  patch({
                    ...lesson,
                    marks: [
                      ...lesson.marks,
                      {
                        skillId,
                        label: option?.label ?? skillId,
                        stanceId: state.conventions.stances[2]?.id ?? "practice",
                        evidence: "",
                        positionId: position.id,
                        core: option?.core ?? true,
                        on: true,
                      },
                    ],
                  });
                }}
              >
                <option value="">选择技能</option>
                {addable
                  .filter((item) => !lesson.marks.some((mark) => mark.skillId === item.skillId))
                  .map((item) => (
                    <option key={item.skillId} value={item.skillId}>
                      {item.label}
                    </option>
                  ))}
              </select>
              <small>新加的一项要写上这盘里的证据，才会进跟踪图。</small>
            </label>
            <label className="checkline">
              <input
                type="checkbox"
                checked={lesson.thinkingOn}
                onChange={(event) => patch({ ...lesson, thinkingOn: event.target.checked })}
              />
              记下思考过程。第一期由教练标，系统不自动判断。
            </label>
            {lesson.thinkingOn ? (
              <>
                <textarea
                  rows={2}
                  aria-label="思考过程"
                  value={lesson.thinkingNote}
                  onChange={(event) => patch({ ...lesson, thinkingNote: event.target.value })}
                />
                <CitationNotes ids={game.thinking.citationIds} />
              </>
            ) : null}
            <label className="checkline">
              <input
                type="checkbox"
                checked={lesson.timeOn}
                onChange={(event) => patch({ ...lesson, timeOn: event.target.checked })}
              />
              时限意识可以记一笔，不是这节的核心。
            </label>
            {lesson.timeOn ? (
              <textarea
                rows={2}
                aria-label="时限意识"
                value={lesson.timeNote}
                onChange={(event) => patch({ ...lesson, timeNote: event.target.value })}
              />
            ) : null}
            {student.goalCitationIds && student.goalCitationIds.length > 0 ? (
              <div className="goal-note">
                <p>
                  <strong>训练目标。</strong>
                  {student.goal}
                </p>
                <CitationNotes ids={student.goalCitationIds} />
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function RawReview({ studentId, gameId }: { studentId: string; gameId: string }) {
  const { state, setState } = useCoach();
  const student = state.students.find((item) => item.id === studentId);
  const game = state.games.find((item) => item.id === gameId);
  const read = useMemo(() => (game ? readPgn(game.pgn) : null), [game]);
  const [boardPly, setBoardPly] = useState(0);
  const [flipped, setFlipped] = useState(false);
  if (!student || !game || !read || !read.ok) return <p>这盘谱读不下来。</p>;
  const orientation: Color = flipped ? (game.childColor === "w" ? "b" : "w") : game.childColor;
  const arrival = arrivalAt(read, boardPly);
  return (
    <section data-screen="raw">
      <p className="back">
        <a href={`#/students/${student.id}`}>返回档案</a>
      </p>
      <h1>{game.title}</h1>
      <p className="note">
        样例限制：这盘棋没有预先准备的关键局面。棋盘和着法可以看。引擎偏好、适合的着法、技能标记都待教练补充。这里不会编造引擎评分。
      </p>
      <p className="quiet">
        {game.opponent}。{game.resultLabel}。{game.timeControlNote}
      </p>
      <label className="inline-field">
        这盘孩子执
        <select
          value={game.childColor}
          onChange={(event) =>
            setState({
              ...state,
              games: state.games.map((item) =>
                item.id === game.id ? { ...item, childColor: event.target.value as Color } : item,
              ),
            })
          }
        >
          <option value="w">白</option>
          <option value="b">黑</option>
        </select>
      </label>
      <Board
        fen={fenAt(read, boardPly)}
        orientation={orientation}
        last={arrival ? { from: arrival.from, to: arrival.to } : null}
        arrows={[]}
        watch={[]}
        label="导入的对局"
      />
      <div className="actions">
        <Button kind="quiet" onClick={() => setFlipped((value) => !value)}>
          翻转棋盘
        </Button>
      </div>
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
    </section>
  );
}

function CitationNotes({ ids }: { ids: readonly string[] | undefined }) {
  const items = resolveCitations(ids);
  if (items.length === 0) return null;
  return (
    <div className="citations">
      {items.map((item) => (
        <p key={item.id} className="citation" data-citation={item.id}>
          {formatCitation(item)}{" "}
          <a href={item.compiledUrl} target="_blank" rel="noopener noreferrer">
            编译页
          </a>
        </p>
      ))}
    </div>
  );
}

function arrowsFor(
  position: Position,
  taughtSan: string | null,
  read: Extract<ReturnType<typeof readPgn>, { ok: true }>,
): BoardArrow[] {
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

function addableSkills(endgames: { id: string; label: string }[], themes: { id: string; label: string }[]) {
  return [
    { skillId: "safety", label: "安全性", core: true },
    { skillId: "opening", label: "开局原则", core: true },
    ...themes.map((theme) => ({ skillId: `tactic:${theme.id}`, label: `战术 · ${theme.label}`, core: true })),
    ...endgames.map((endgame) => ({
      skillId: `endgame:${endgame.id}`,
      label: `残局 · ${endgame.label}`,
      core: true,
    })),
  ];
}
