import { describe, expect, it } from "vitest"
import { frontmatterMeta, readingMinutes, relatedPosts, sitemapLastmod, sortPosts, usedCategories, type PostLike } from "../../src/lib/posts.ts"

const post = (id: string, date: string, category: PostLike["data"]["category"], tags: string[] = [], draft = false): PostLike => ({
  id,
  data: { publishedAt: new Date(date), category, tags, draft },
})

const posts = [
  post("a", "2025-01-01", "videojuegos", ["rpg"]),
  post("b", "2025-03-01", "videojuegos"),
  post("c", "2025-02-01", "libros", ["rpg"]),
  post("d", "2025-04-01", "videojuegos", ["rpg", "indie"]),
  post("borrador", "2025-05-01", "videojuegos", [], true),
]

describe("posts", () => {
  it("ordena por fecha y oculta borradores salvo que se pidan", () => {
    expect(sortPosts(posts).map((p) => p.id)).toEqual(["d", "b", "c", "a"])
    expect(sortPosts(posts, true)[0].id).toBe("borrador")
  })

  it("relacionados: misma categoría > tags en común > fecha, y rellena con otras categorías", () => {
    const published = sortPosts(posts)
    const current = published.find((p) => p.id === "a")!
    expect(relatedPosts(current, published).map((p) => p.id)).toEqual(["d", "b", "c"])
    expect(relatedPosts(current, published, 1).map((p) => p.id)).toEqual(["d"])
  })

  it("tiempo de lectura nunca baja de 1 minuto", () => {
    expect(readingMinutes("")).toBe(1)
    expect(readingMinutes("palabra ".repeat(1100))).toBe(5)
  })

  it("solo devuelve categorías con artículos", () => {
    expect(usedCategories(sortPosts(posts))).toEqual(["videojuegos", "libros"])
  })

  it("lastmod del sitemap: la del artículo, o la del más reciente de cada listado", () => {
    const withUpdate = { ...post("c", "2025-02-01", "libros"), data: { ...post("c", "2025-02-01", "libros").data, updatedAt: new Date("2025-06-01") } }
    const lastmod = sitemapLastmod([...posts.filter((p) => p.id !== "c"), withUpdate])
    expect(lastmod("/a")).toEqual(new Date("2025-01-01"))
    expect(lastmod("/c")).toEqual(new Date("2025-06-01"))
    expect(lastmod("/")).toEqual(new Date("2025-06-01"))
    expect(lastmod("/articulos/2")).toEqual(new Date("2025-06-01"))
    expect(lastmod("/categoria/videojuegos")).toEqual(new Date("2025-04-01"))
    expect(lastmod("/borrador")).toBeUndefined()
    expect(lastmod("/privacidad")).toBeUndefined()
  })

  it("lee del frontmatter las fechas, la categoría y el borrador, con comentarios como en la plantilla del README", () => {
    const md = `---
title: "Título del artículo"
publishedAt: 2026-10-05
updatedAt: 2026-10-10        # opcional
category: videojuegos         # videojuegos | libros | cine | tecnologia | anime
draft: true                   # opcional
---

## Primer apartado
`
    expect(frontmatterMeta("mi-post", md)).toEqual({
      id: "mi-post",
      data: { publishedAt: new Date("2026-10-05"), updatedAt: new Date("2026-10-10"), category: "videojuegos", tags: [], draft: true },
    })
    expect(frontmatterMeta("x", `---\npublishedAt: "2026-01-12"\ncategory: anime\n---\n`).data).toMatchObject({
      publishedAt: new Date("2026-01-12"),
      updatedAt: undefined,
      draft: false,
    })
  })
})
