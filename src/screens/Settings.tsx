import { useState } from "react";
import { createInitialState, updateConventions } from "../domain/state";
import type { Conventions } from "../domain/types";
import { Button, Field } from "../components/ui";
import { useCoach } from "../state/store";

export function Settings() {
  const { state, setState } = useCoach();
  const [armed, setArmed] = useState(false);
  const [themeLabel, setThemeLabel] = useState("");
  const [timeLabel, setTimeLabel] = useState("");
  const [stanceLabel, setStanceLabel] = useState("");
  const [stancePoints, setStancePoints] = useState("1");
  const conventions = state.conventions;

  function write(next: Conventions) {
    setState(updateConventions(state, next));
  }

  return (
    <section data-screen="settings">
      <h1>教学约定</h1>
      <p className="lead">分值、时限和战术主题都由教练定。这里不是平台标准。</p>

      <h2>教学用分值</h2>
      <p>
        这些分数是教学约定，用来看同一项技能在几盘棋里怎么变。不能拿来算「这步亏了几分」，也不是引擎评估。
      </p>
      <div className="editor">
        {conventions.stances.map((stance) => (
          <div key={stance.id} className="editor-row">
            <input
              aria-label={`${stance.label}的说法`}
              value={stance.label}
              onChange={(event) =>
                write({
                  ...conventions,
                  stances: conventions.stances.map((item) =>
                    item.id === stance.id ? { ...item, label: event.target.value } : item,
                  ),
                })
              }
            />
            <input
              aria-label={`${stance.label}的约定分`}
              type="number"
              value={stance.points}
              onChange={(event) =>
                write({
                  ...conventions,
                  stances: conventions.stances.map((item) =>
                    item.id === stance.id ? { ...item, points: Number(event.target.value) } : item,
                  ),
                })
              }
            />
            <Button
              kind="quiet"
              disabled={conventions.stances.length <= 2}
              onClick={() =>
                write({
                  ...conventions,
                  stances: conventions.stances.filter((item) => item.id !== stance.id),
                })
              }
            >
              删除这档
            </Button>
          </div>
        ))}
      </div>
      <div className="editor-row">
        <input
          aria-label="新的一档说法"
          value={stanceLabel}
          placeholder="新的一档说法"
          onChange={(event) => setStanceLabel(event.target.value)}
        />
        <input
          aria-label="新的一档约定分"
          type="number"
          value={stancePoints}
          onChange={(event) => setStancePoints(event.target.value)}
        />
        <Button
          kind="quiet"
          onClick={() => {
            const label = stanceLabel.trim();
            if (!label) return;
            write({
              ...conventions,
              stances: [
                ...conventions.stances,
                { id: `stance-${String(Date.now())}`, label, points: Number(stancePoints) || 0 },
              ],
            });
            setStanceLabel("");
          }}
        >
          加一档
        </Button>
      </div>

      <h2>常用对局时限</h2>
      <p>这里是你上课常用的对局时限，由你增删。不是平台规定的标准训练时限。</p>
      <ul className="plain">
        {conventions.timeControls.map((item) => (
          <li key={item.id}>
            <span>{item.label}</span>
            <Button
              kind="quiet"
              onClick={() =>
                write({
                  ...conventions,
                  timeControls: conventions.timeControls.filter((time) => time.id !== item.id),
                })
              }
            >
              删除
            </Button>
          </li>
        ))}
      </ul>
      <Field label="加一种时限">
        <input value={timeLabel} onChange={(event) => setTimeLabel(event.target.value)} />
      </Field>
      <div className="actions">
        <Button
          kind="quiet"
          onClick={() => {
            const label = timeLabel.trim();
            if (!label) return;
            write({
              ...conventions,
              timeControls: [...conventions.timeControls, { id: `tc-${String(Date.now())}`, label }],
            });
            setTimeLabel("");
          }}
        >
          加入时限
        </Button>
      </div>

      <h2>战术主题</h2>
      <p>默认放了一套常见主题，可以增删。战术跨阶段跟踪，不在这里规定有几种。</p>
      <ul className="plain">
        {conventions.themes.map((theme) => (
          <li key={theme.id}>
            <span>{theme.label}</span>
            <Button
              kind="quiet"
              onClick={() =>
                write({
                  ...conventions,
                  themes: conventions.themes.filter((item) => item.id !== theme.id),
                })
              }
            >
              删除
            </Button>
          </li>
        ))}
      </ul>
      <Field label="加一个主题">
        <input value={themeLabel} onChange={(event) => setThemeLabel(event.target.value)} />
      </Field>
      <div className="actions">
        <Button
          kind="quiet"
          onClick={() => {
            const label = themeLabel.trim();
            if (!label) return;
            write({
              ...conventions,
              themes: [...conventions.themes, { id: `theme-${String(Date.now())}`, label }],
            });
            setThemeLabel("");
          }}
        >
          加入主题
        </Button>
      </div>

      <h2>样例数据</h2>
      <p className="quiet">恢复后，档案、复盘改写和这里的约定都回到最初的样例。</p>
      <Button
        kind="quiet"
        onClick={() => {
          if (!armed) {
            setArmed(true);
            return;
          }
          setState(createInitialState());
          setArmed(false);
        }}
      >
        {armed ? "再按一次，确认恢复样例" : "恢复样例数据"}
      </Button>
    </section>
  );
}
