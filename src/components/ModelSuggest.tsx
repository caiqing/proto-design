import { characterLabel } from "../domain/labels";
import type { ModelCitation } from "../domain/modelClient";
import type { CoachCandidate, CoachGeneration } from "../../shared/modelOutput.ts";
import { CitationNotes } from "./Citations";
import { Button } from "./ui";

export function ModelSuggest({
  busy,
  error,
  generation,
  warnings,
  citations,
  askLabel,
  sampleStillThere,
  onAsk,
  onAdopt,
  onSkills,
  embedded = false,
}: {
  busy: boolean;
  error: string;
  generation: CoachGeneration | null;
  warnings: string[];
  citations: ModelCitation[];
  askLabel: string;
  sampleStillThere: boolean;
  onAsk: () => void;
  onAdopt: ((candidate: CoachCandidate) => void) | null;
  onSkills?: () => void;
  embedded?: boolean;
}) {
  return (
    <div className="model-suggest" data-model={error ? "error" : generation ? "ready" : "idle"}>
      {embedded ? null : (
        <>
          <div className="actions">
            <Button onClick={onAsk} disabled={busy}>
              {busy ? "正在请模型写建议" : askLabel}
            </Button>
          </div>
          <p className="quiet">模型写的是给教练的草稿，不是引擎评分。写不成会直接说明，不会把事先写好的样例说成模型结果。</p>
        </>
      )}
      {error ? (
        <p className="warn" role="alert">
          {error}
        </p>
      ) : null}
      {generation ? (
        <>
          {sampleStillThere ? <p className="quiet">事先写好的样例还在。下面这次是模型写的。</p> : null}
          <p>{generation.dialogue}</p>
          {warnings.map((warning) => (
            <p key={warning} className="quiet">
              {warning}
            </p>
          ))}
          {generation.moments.map((moment) => {
            const engine = moment.candidates.find((item) => item.engine);
            const suitable = moment.candidates.find((item) => item.suitable);
            const alternates = moment.candidates.filter((item) => !item.engine && !item.suitable);
            return (
              <div key={`${String(moment.ply)}-${moment.title}`}>
                <h2>{moment.title}</h2>
                <div className="pair">
                  <section>
                    <h2>引擎更偏爱的</h2>
                    {engine ? <CandidateBlock candidate={engine} citations={citations} onAdopt={onAdopt} /> : <p>这一栏没有单独的着法。</p>}
                  </section>
                  <section>
                    <h2>更适合这个孩子的</h2>
                    <p className="quiet">适合的原因只讲计算负担、是否对攻、是否符合当前训练目标。</p>
                    {suitable ? (
                      <CandidateBlock candidate={suitable} citations={citations} onAdopt={onAdopt} />
                    ) : (
                      <p>这一栏没有单独的着法。</p>
                    )}
                  </section>
                </div>
                {engine && suitable && engine.san === suitable.san ? (
                  <p className="quiet">同一步。上面是引擎的理由，下面是适合这个孩子的理由。</p>
                ) : null}
                {alternates.length > 0 ? (
                  <div className="alternates">
                    <h2>另外可以对照的着法</h2>
                    {alternates.map((candidate) => (
                      <CandidateBlock key={candidate.san} candidate={candidate} citations={citations} onAdopt={onAdopt} />
                    ))}
                  </div>
                ) : null}
                {moment.skillNotes.length > 0 ? (
                  <>
                    <h2>可以标的技能</h2>
                    {moment.skillNotes.map((note) => (
                      <p key={note}>{note}</p>
                    ))}
                    {onSkills ? (
                      <Button kind="quiet" onClick={onSkills}>
                        去给技能打标记
                      </Button>
                    ) : null}
                  </>
                ) : null}
              </div>
            );
          })}
        </>
      ) : null}
    </div>
  );
}

function CandidateBlock({
  candidate,
  citations,
  onAdopt,
}: {
  candidate: CoachCandidate;
  citations: ModelCitation[];
  onAdopt: ((candidate: CoachCandidate) => void) | null;
}) {
  return (
    <>
      <p className="move-name">
        {candidate.gloss}（{candidate.san}）
      </p>
      <p>{characterLabel(candidate.character)}</p>
      {candidate.engineReason ? <p>{candidate.engineReason}</p> : null}
      {candidate.suitableReason ? <p>{candidate.suitableReason}</p> : null}
      {candidate.note ? <p>{candidate.note}</p> : null}
      <CitationNotes ids={candidate.citationIds} extra={citations} />
      {onAdopt ? (
        <Button kind="quiet" onClick={() => onAdopt(candidate)}>
          这节教这一步，仍可改写
        </Button>
      ) : null}
    </>
  );
}
