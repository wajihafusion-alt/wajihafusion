import mainWorker from "./worker.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/admin-image-proxy") {
      const source = url.searchParams.get("url");
      if (!source) return new Response("Missing image URL", { status: 400 });
      let imageUrl;
      try { imageUrl = new URL(source); } catch { return new Response("Invalid image URL", { status: 400 }); }
      const allowedHost = imageUrl.hostname === "supabase.co" || imageUrl.hostname.endsWith(".supabase.co");
      const allowedPath = imageUrl.pathname.startsWith("/storage/v1/object/public/product-images/") ||
        imageUrl.pathname.startsWith("/storage/v1/render/image/public/product-images/");
      if (imageUrl.protocol !== "https:" || !allowedHost || !allowedPath) {
        return new Response("Blocked image source: " + imageUrl.hostname + imageUrl.pathname, { status: 403 });
      }
      const upstream = await fetch(imageUrl.toString(), { headers: { "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8" }, cf: { cacheTtl: 3600, cacheEverything: true } });
      if (!upstream.ok) return new Response("Supabase image returned HTTP " + upstream.status, { status: upstream.status });
      const contentType = upstream.headers.get("content-type") || "";
      if (!contentType.toLowerCase().startsWith("image/")) {
        return new Response("Supabase returned non-image content: " + contentType, { status: 502 });
      }
      const headers = new Headers();
      headers.set("Content-Type", contentType);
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
