import mainWorker from "./worker.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/admin-image-proxy") {
      const source = url.searchParams.get("url");
      if (!source) return new Response("Missing image URL", { status: 400 });
      let imageUrl;
      try { imageUrl = new URL(source); } catch { return new Response("Invalid image URL", { status: 400 }); }
      const isSupabase = (imageUrl.hostname === "supabase.co" || imageUrl.hostname.endsWith(".supabase.co")) &&
        (imageUrl.pathname.startsWith("/storage/v1/object/public/product-images/") ||
         imageUrl.pathname.startsWith("/storage/v1/render/image/public/product-images/"));
      const isDropBazar = imageUrl.hostname === "dropbazarbd.com" &&
        imageUrl.pathname.startsWith("/storage/products/");
      if (imageUrl.protocol !== "https:" || (!isSupabase && !isDropBazar)) {
        return new Response("Blocked image source: " + imageUrl.hostname + imageUrl.pathname, { status: 403 });
      }
      const upstream = await fetch(imageUrl.toString(), { headers: { "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8" }, cf: { cacheTtl: 3600, cacheEverything: true } });
      if (!upstream.ok) return new Response((isDropBazar ? "DropBazarBD" : "Supabase") + " image returned HTTP " + upstream.status, { status: upstream.status });
      const contentType = upstream.headers.get("content-type") || "";
      if (!contentType.toLowerCase().startsWith("image/")) {
        return new Response("Image source returned non-image content: " + contentType, { status: 502 });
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
