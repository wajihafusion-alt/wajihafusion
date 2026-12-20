import mainWorker from "./worker.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/admin-image-proxy") {
      const source = url.searchParams.get("url");
      if (!source) return new Response("Missing image URL", { status: 400 });
      let imageUrl;
      try { imageUrl = new URL(source); } catch { return new Response("Invalid image URL", { status: 400 }); }
      if (imageUrl.hostname !== "bvijessvvuaeehjqfkce.supabase.co" ||
          !imageUrl.pathname.startsWith("/storage/v1/object/public/product-images/") ||
          !["https:"].includes(imageUrl.protocol)) {
        return new Response("Image source not allowed", { status: 403 });
      }
      const upstream = await fetch(imageUrl.toString(), { cf: { cacheTtl: 3600, cacheEverything: true } });
      if (!upstream.ok) return new Response("Product image fetch failed", { status: upstream.status });
      const headers = new Headers(upstream.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cache-Control", "public, max-age=3600");
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(upstream.body, { status: 200, headers });
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      url.pathname = "/admin.html";
      const adminRequest = new Request(url.toString(), request);
      return mainWorker.fetch(adminRequest, env, ctx);
    }
    return mainWorker.fetch(request, env, ctx);
  }
};
