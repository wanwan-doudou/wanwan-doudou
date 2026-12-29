import { searchContent } from "@/lib/content/search";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return Response.json(searchContent({
    query: params.getAll(params.has("q") ? "q" : "query"), category: params.getAll("category"),
    tag: params.getAll("tag"), page: params.getAll("page"), pageSize: params.getAll("pageSize"),
  }));
}
