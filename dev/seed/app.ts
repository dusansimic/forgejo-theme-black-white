export interface Item {
  id: number;
  title: string;
  done?: boolean;
}

const items: Item[] = [
  { id: 1, title: "Write theme", done: true },
  { id: 2, title: "Check contrast" },
];

export async function load(url: string): Promise<Item[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Item[];
}

export const open = items.filter((i) => !i.done).map((i) => i.title.toUpperCase());
console.log(open, 3.14, /re+gex/g, null, undefined);
