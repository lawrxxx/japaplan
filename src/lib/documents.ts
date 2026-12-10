export function docKey(pathway: string, doc: string) {
  return `${pathway}:${doc.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60)}`;
}
