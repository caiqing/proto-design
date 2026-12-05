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
      <p className="lead">课前单独准备。从导航直接进入，不必先打开某一局或某个局面。</p>
      <p className="quiet">样例。系统给建议，教练圈定。产出是给教练的草稿，不是直接给孩子的完成课。</p>
      <CoachTalk mode="prepare" showBoard />
    </section>
  );
}
