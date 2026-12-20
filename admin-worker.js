import mainWorker from "./worker.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/" || url.pathname === "/index.html") {
      url.pathname = "/admin.html";
      const adminRequest = new Request(url.toString(), request);
      return mainWorker.fetch(adminRequest, env, ctx);
    }
    return mainWorker.fetch(request, env, ctx);
  }
};
