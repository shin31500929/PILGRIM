import { type ReactNode, cloneElement, isValidElement } from "react";

/**
 * サーバーコンポーネント（async の関数）を先に実行して、ふつうの要素に置き換える。
 * ブラウザの React は async のコンポーネントを表示できないため
 */
export async function resolveAsync(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveAsync));
  if (!isValidElement<Record<string, unknown>>(node)) return node;
  const { type, props, key } = node;
  if (typeof type === "function" && type.constructor.name === "AsyncFunction") {
    const rendered = await resolveAsync(
      await (type as (p: typeof props) => Promise<ReactNode>)(props),
    );
    return isValidElement(rendered) && key !== null ? cloneElement(rendered, { key }) : rendered;
  }
  const changed: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(props)) {
    if (name === "children" || !(isValidElement(value) || Array.isArray(value))) continue;
    if (Array.isArray(value) && !value.some(isValidElement)) continue;
    changed[name] = await resolveAsync(value as ReactNode);
  }
  const { children } = props as { children?: ReactNode };
  // 1つずつ渡すと、並びが固定の子に key を求められない
  return Array.isArray(children)
    ? cloneElement(node, changed, ...(await Promise.all(children.map(resolveAsync))))
    : cloneElement(node, changed, await resolveAsync(children));
}
