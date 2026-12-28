import { getCategories } from "../api";

/** The public tree has the pictures of both levels. The category detail only has its children's. */
export async function categoryPicture(slug: string) {
  const categories = await getCategories("ar");
  return categories
    .flatMap((category) => [category, ...category.children])
    .find((category) => category.slug === slug)?.imageUrl;
}
