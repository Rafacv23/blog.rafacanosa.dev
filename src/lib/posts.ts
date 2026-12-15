import type { Category } from "./site"

// Lo mínimo que necesitan estas funciones; las entradas de la colección lo cumplen.
export type PostLike = {
  id: string
  body?: string
  data: { publishedAt: Date; updatedAt?: Date; category: Category; tags: string[]; draft: boolean }
}

export function sortPosts<T extends PostLike>(posts: T[], includeDrafts = false): T[] {
  return posts
    .filter((p) => includeDrafts || !p.data.draft)
    .sort((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime())
}

/** Misma categoría > más tags en común > más reciente. Si faltan, rellena con los últimos. */
export function relatedPosts<T extends PostLike>(current: T, posts: T[], limit = 6): T[] {
  const score = (p: T) =>
    (p.data.category === current.data.category ? 100 : 0) +
    p.data.tags.filter((t) => current.data.tags.includes(t)).length
  return posts
    .filter((p) => p.id !== current.id)
    .sort((a, b) => score(b) - score(a) || b.data.publishedAt.getTime() - a.data.publishedAt.getTime())
    .slice(0, limit)
}

export function readingMinutes(markdown = ""): number {
  const words = markdown.split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 220))
}

export function usedCategories<T extends PostLike>(posts: T[]): Category[] {
  return [...new Set(posts.map((p) => p.data.category))]
}

/** Lo justo para el lastmod, leído del frontmatter a mano: astro.config no puede usar getCollection. */
export function frontmatterMeta(id: string, markdown: string): PostLike {
  const fm = markdown.split("---")[1] ?? ""
  const get = (key: string) =>
    fm.match(new RegExp(`^${key}:(.*)$`, "m"))?.[1].replace(/#.*/, "").trim().replace(/^["']|["']$/g, "") ?? ""
  const updatedAt = get("updatedAt")
  return {
    id,
    data: {
      publishedAt: new Date(get("publishedAt")),
      updatedAt: updatedAt ? new Date(updatedAt) : undefined,
      category: get("category") as Category,
      tags: [],
      draft: get("draft") === "true",
    },
  }
}

/** lastmod de cada ruta del sitemap: la fecha del artículo, o la del más reciente de su listado (paginado incluido). */
export function sitemapLastmod<T extends PostLike>(posts: T[]): (path: string) => Date | undefined {
  const newest = (list: T[]) => list.map((p) => p.data.updatedAt ?? p.data.publishedAt).sort((a, b) => b.getTime() - a.getTime())[0]
  const published = sortPosts(posts)
  return (path) => {
    const base = path.replace(/\/\d+$/, "")
    if (base === "/" || base === "/articulos") return newest(published)
    const category = base.match(/^\/categoria\/([^/]+)$/)?.[1]
    if (category) return newest(published.filter((p) => p.data.category === category))
    return newest(published.filter((p) => `/${p.id}` === base))
  }
}
