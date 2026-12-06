/**
 * <jsflow-embed> — embed a runnable JS Flow Visualizer snippet anywhere.
 *
 * Usage:
 *   <script src="https://your-host/embed.js" async></script>
 *   <jsflow-embed
 *     src="https://your-host"
 *     title="Factorial, step by step"
 *     code="console.log(1 + 2);"></jsflow-embed>
 *
 * Attributes: src (app origin, default the placeholder production host),
 * code (inline snippet, base64url-encoded into the iframe URL with the
 * same scheme as playground share links), title, height (initial px).
 * The iframe posts its content height back for automatic resizing.
 */
(function () {
  "use strict";
  var DEFAULT_ORIGIN = "https://jsflow-visualizer.vercel.app";

  function encodeShareCode(code) {
    var bytes = new TextEncoder().encode(code);
    var binary = "";
    for (var i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
  }

  class JsFlowEmbed extends HTMLElement {
    connectedCallback() {
      var origin = (this.getAttribute("src") || DEFAULT_ORIGIN).replace(
        /\/+$/,
        "",
      );
      var title = this.getAttribute("title") || "JS Flow Visualizer";
      var height = this.getAttribute("height") || "480";
      var params = new URLSearchParams({ title: title });
      var code = this.getAttribute("code");
      if (code) params.set("code", encodeShareCode(code));

      var iframe = document.createElement("iframe");
      iframe.src = origin + "/embed?" + params.toString();
      iframe.title = title;
      iframe.loading = "lazy";
      iframe.setAttribute("allowfullscreen", "");
      iframe.style.cssText =
        "width:100%;height:" +
        height +
        "px;border:0;border-radius:12px;display:block;background:transparent";

      this._onMessage = (event) => {
        if (
          event.data &&
          event.data.type === "jsflow-embed-resize" &&
          typeof event.data.height === "number" &&
          event.source === iframe.contentWindow
        ) {
          iframe.style.height = event.data.height + "px";
        }
      };
      window.addEventListener("message", this._onMessage);
      this.appendChild(iframe);
    }

    disconnectedCallback() {
      if (this._onMessage) {
        window.removeEventListener("message", this._onMessage);
        this._onMessage = null;
      }
    }
  }

  if (!customElements.get("jsflow-embed")) {
    customElements.define("jsflow-embed", JsFlowEmbed);
  }
})();
