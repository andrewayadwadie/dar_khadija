/** The page an address shows, without the number of her order. The query is never part of it. */
export const pagePattern = (path: string) =>
  path.replace(/(\/account\/orders|\/checkout\/success)\/.+/, "$1/[number]");
