import { DomUtils, ElementType, parseDocument } from "htmlparser2";

export type Node = ReturnType<typeof parseDocument>["children"][number];

/** A heading of the second level with everything up to the next one. */
export interface Section {
  heading: Node | null;
  blocks: Node[];
}

type Element = Extract<Node, { attribs: unknown }>;

export const isTag = (node: Node): node is Element => "attribs" in node;
/** The words between the tags. A comment has data too, and is none. */
export const isText = (node: Node): node is Extract<Node, { type: ElementType.ElementType.Text }> =>
  node.type === ElementType.ElementType.Text;

export const isElement = (node: Node, ...names: string[]) =>
  isTag(node) && names.includes(node.name);

const hasPicture = (node: Node): boolean =>
  isElement(node, "img") || (isTag(node) && node.children.some(hasPicture));

/** An empty line in the editor, or the space between two tags. */
const isEmpty = (node: Node) =>
  !hasPicture(node) && !(isTag(node) || isText(node) ? DomUtils.textContent(node) : "").trim();

/** The parts of a text that the API has cleaned, without the empty ones. */
export function readSections(html: string): Section[] {
  const sections: Section[] = [{ heading: null, blocks: [] }];
  for (const node of parseDocument(html).children) {
    if (isEmpty(node)) continue;
    if (isElement(node, "h2")) sections.push({ heading: node, blocks: [] });
    else sections.at(-1)?.blocks.push(node);
  }
  return sections.filter(({ heading, blocks }) => heading || blocks.length > 0);
}

/** Takes the first paragraph out, when the text begins with one. */
export function takeLead(sections: Section[]): [string | null, Section[]] {
  const [first, ...rest] = sections;
  const [lead, ...blocks] = first?.blocks ?? [];
  if (!first || first.heading || !lead || !isElement(lead, "p") || hasPicture(lead)) {
    return [null, sections];
  }
  return [
    DomUtils.textContent(lead).trim(),
    blocks.length > 0 ? [{ ...first, blocks }, ...rest] : rest,
  ];
}

/** Two or more small headings, each with its own text and nothing before them. */
export function readCards({ blocks }: Section) {
  const cards: { heading: Node; blocks: Node[] }[] = [];
  for (const block of blocks) {
    if (isElement(block, "h3")) cards.push({ heading: block, blocks: [] });
    else if (cards.length === 0) return null;
    else cards.at(-1)?.blocks.push(block);
  }
  return cards.length > 1 ? cards : null;
}
