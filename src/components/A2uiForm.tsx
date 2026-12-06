import { Button, Field } from "./ui";
import {
  primaryActionName,
  resolveActionContext,
  resolveStringList,
  resolveText,
  type A2uiNode,
  type DynamicString,
  type SurfaceModel,
} from "../../shared/a2ui.ts";

export function A2uiForm({
  surface,
  onChange,
  onAction,
}: {
  surface: SurfaceModel;
  onChange: (path: string, value: unknown) => void;
  onAction: (name: string, context: Record<string, unknown>) => void;
}) {
  const actionName = primaryActionName(surface);
  return (
    <form
      className="a2ui-form"
      data-a2ui={actionName}
      data-surface={surface.id}
      onSubmit={(event) => {
        event.preventDefault();
        const button = primaryButton(surface);
        if (!button) return;
        onAction(button.action.event.name, resolveActionContext(button.action.event.context, surface.data));
      }}
    >
      <NodeView id="root" surface={surface} onChange={onChange} />
    </form>
  );
}

function NodeView({
  id,
  surface,
  onChange,
}: {
  id: string;
  surface: SurfaceModel;
  onChange: (path: string, value: unknown) => void;
}) {
  const node = surface.components[id];
  if (!node) return null;
  switch (node.component) {
    case "Column":
      return (
        <div className="a2ui-column">
          {node.children.map((child) => (
            <NodeView key={child} id={child} surface={surface} onChange={onChange} />
          ))}
        </div>
      );
    case "Text":
      return <p>{resolveText(node.text, surface.data)}</p>;
    case "TextField":
      return <TextInput node={node} data={surface.data} onChange={onChange} />;
    case "ChoicePicker":
      return <Choices node={node} data={surface.data} onChange={onChange} />;
    case "Button": {
      const child = surface.components[node.child];
      const label = resolveText(child && child.component === "Text" ? child.text : undefined, surface.data);
      return (
        <div className="actions">
          <Button type={node.variant === "primary" ? "submit" : "button"} kind={node.variant === "primary" ? "primary" : "quiet"}>
            {label || "提交"}
          </Button>
        </div>
      );
    }
    default: {
      const neverNode: never = node;
      return neverNode;
    }
  }
}

function TextInput({
  node,
  data,
  onChange,
}: {
  node: Extract<A2uiNode, { component: "TextField" }>;
  data: unknown;
  onChange: (path: string, value: unknown) => void;
}) {
  const label = resolveText(node.label, data);
  const path = pathOf(node.value);
  const value = resolveText(node.value, data);
  const placeholder = resolveText(node.placeholder, data);
  const long = node.variant === "longText";
  return (
    <Field label={label}>
      {long ? (
        <textarea rows={5} aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(path, event.target.value)} />
      ) : (
        <input aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(path, event.target.value)} />
      )}
    </Field>
  );
}

function Choices({
  node,
  data,
  onChange,
}: {
  node: Extract<A2uiNode, { component: "ChoicePicker" }>;
  data: unknown;
  onChange: (path: string, value: unknown) => void;
}) {
  const label = resolveText(node.label, data);
  const selected = resolveStringList(node.value, data);
  const multiple = node.variant === "multipleSelection";
  return (
    <fieldset className="a2ui-choices">
      <legend>{label}</legend>
      {node.options.map((option) => {
        const text = resolveText(option.label, data);
        const checked = selected.includes(option.value);
        return (
          <label key={option.value} className="checkline">
            <input
              type={multiple ? "checkbox" : "radio"}
              name={`${node.id}-choice`}
              checked={checked}
              onChange={() => {
                const next = multiple
                  ? checked
                    ? selected.filter((item) => item !== option.value)
                    : [...selected, option.value]
                  : [option.value];
                onChange(node.value["@path"], next);
              }}
            />
            {text}
          </label>
        );
      })}
    </fieldset>
  );
}

function primaryButton(surface: SurfaceModel): Extract<A2uiNode, { component: "Button" }> | null {
  for (const node of Object.values(surface.components)) {
    if (node.component === "Button" && node.variant === "primary") return node;
  }
  return null;
}

function pathOf(value: DynamicString): string {
  return typeof value === "string" ? "" : value["@path"];
}
