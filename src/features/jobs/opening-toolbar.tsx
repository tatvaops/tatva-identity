import { Children, isValidElement, type ReactNode } from "react";
import { DirectoryToolbar } from "@/features/identiti/directory-kit";
import type { ToolbarSelect, ToolbarText, ToolbarToggle } from "@/features/identiti/directory-shared";
import { cn } from "@/lib/utils";

export type OpeningToolbarFields = {
  search: ToolbarText | null;
  texts: ToolbarText[];
  selects: ToolbarSelect[];
  toggles: ToolbarToggle[];
};

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

const str = (value: unknown) => (typeof value === "string" && value ? value : undefined);

/**
 * Reads the filter fields a board declared as children (a search field, text
 * fields, a select, a checkbox) and returns them as plain descriptions for the
 * shared DirectoryToolbar. Parameter names, values, defaults, ids, labels and
 * placeholders are taken as written; the children's own markup is not used.
 *
 * Recognised: any element with `name` and `label` props (a text field; the
 * search field when `type="search"`), `<select name>` with `<option>` children
 * (labelled by the `<label htmlFor>` that names its id), and
 * `<input type="checkbox" name>` inside a `<label>`.
 */
export function readOpeningFields(children: ReactNode): OpeningToolbarFields {
  const fields: OpeningToolbarFields = { search: null, texts: [], selects: [], toggles: [] };
  const labels = new Map<string, string>();

  const walk = (node: ReactNode, enclosingLabel?: string) => {
    Children.forEach(node, (child) => {
      if (!isValidElement(child)) return;
      const props = child.props as Record<string, unknown> & { children?: ReactNode };
      const name = str(props.name);
      if (child.type === "label") {
        const text = textOf(props.children).trim();
        const target = str(props.htmlFor);
        if (target) labels.set(target, text);
        walk(props.children, text);
        return;
      }
      if (child.type === "select" && name) {
        const options: Array<readonly [string, string]> = [];
        let anyLabel = "Any";
        Children.forEach(props.children, (option) => {
          if (!isValidElement(option) || option.type !== "option") return;
          const optionProps = option.props as { value?: unknown; children?: ReactNode };
          const text = textOf(optionProps.children).trim();
          const value = optionProps.value === undefined ? text : String(optionProps.value);
          if (value === "") anyLabel = text;
          else options.push([value, text]);
        });
        fields.selects.push({
          name,
          id: str(props.id),
          label: str(props["aria-label"]) ?? enclosingLabel ?? name,
          value: str(props.defaultValue),
          anyLabel,
          options,
        });
        return;
      }
      if (child.type === "input" && name) {
        if (props.type === "checkbox") {
          fields.toggles.push({
            name,
            id: str(props.id),
            label: enclosingLabel ?? str(props["aria-label"]) ?? name,
            value: str(props.value) ?? "on",
            checked: Boolean(props.defaultChecked),
          });
        }
        return;
      }
      if (name && typeof props.label === "string") {
        const field: ToolbarText = {
          name,
          id: str(props.id),
          label: props.label,
          value: str(props.defaultValue),
          placeholder: str(props.placeholder) ?? props.label,
          icon: props.type === "search" ? undefined : (props.icon as ReactNode),
        };
        if (props.type === "search" && !fields.search) fields.search = field;
        else fields.texts.push(field);
        return;
      }
      walk(props.children, enclosingLabel);
    });
  };
  walk(children);

  // A select is labelled by the <label htmlFor> that names its id, wherever that label sits.
  fields.selects = fields.selects.map((select) => {
    const text = select.id ? labels.get(select.id) : undefined;
    return text ? { ...select, label: text } : select;
  });
  return fields;
}

/**
 * Filter toolbar of the job, gig and career boards. The fields are declared as
 * children; they are drawn by the shared DirectoryToolbar so the boards match
 * every other directory: selects and checkboxes apply as soon as they change,
 * text fields on Enter or with the Search button, and on phones the extra
 * fields sit in a Filters sheet.
 */
export function OpeningToolbar({
  action,
  label,
  children,
  className,
}: Readonly<{ action: string; label: string; children: ReactNode; className?: string }>) {
  const fields = readOpeningFields(children);
  if (!fields.search) {
    // Nothing recognisable was declared: keep the plain GET form so no filter is lost.
    return (
      <form
        method="get"
        action={action}
        role="search"
        aria-label={label}
        className={cn("flex flex-col gap-2 lg:flex-row lg:items-center", className)}
      >
        {children}
      </form>
    );
  }
  return (
    <DirectoryToolbar
      path={action}
      label={label}
      className={className}
      search={fields.search}
      texts={fields.texts}
      selects={fields.selects}
      toggles={fields.toggles}
      // The boards print "Filtered by …" and "Clear filters" in their own results bar.
      showActive={false}
    />
  );
}
