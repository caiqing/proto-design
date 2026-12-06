import { CoachTalk } from "../components/CoachTalk";
import { coachTalkEnabled } from "../domain/flags";

export function Talk() {
  if (!coachTalkEnabled) {
    return (
      <section data-screen="talk">
        <h1>课前对话</h1>
        <p>对话这期没有打开。复盘仍从学员进入，已有界面保持原样。</p>
      </section>
    );
  }
  return (
    <section data-screen="talk">
      <h1>课前对话</h1>
      <p className="lead">课前单独准备。用自然语言说你要做什么，不必先打开某一局。</p>
      <p className="quiet">样例。系统用话来回。需要选谱、贴 PGN、选着或打标记时，给出一次性表单，填完就收回。产出是给教练的草稿。</p>
      <CoachTalk mode="prepare" showBoard />
    </section>
  );
}
