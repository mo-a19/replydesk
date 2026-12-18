// ReplyDesk chat button. Opens the chat in an iframe, so site and chat styles never clash.
(() => {
  const script = document.currentScript;
  const slug = script?.dataset.workspace;
  if (!slug || document.getElementById("replydesk-button")) return;

  const button = document.createElement("button");
  button.id = "replydesk-button";
  button.type = "button";
  button.textContent = "Chat with us";
  button.setAttribute("aria-expanded", "false");
  button.style.cssText =
    "position:fixed;right:20px;bottom:20px;z-index:2147483647;border:0;border-radius:999px;padding:14px 20px;background:#0b6b7a;color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(23,32,29,.2)";

  let frame;
  button.addEventListener("click", () => {
    if (!frame) {
      frame = document.createElement("iframe");
      frame.title = "Customer support chat";
      frame.src = new URL(`/chat/${encodeURIComponent(slug)}`, script.src).href;
      frame.style.cssText =
        "position:fixed;right:20px;bottom:84px;z-index:2147483647;width:min(380px,calc(100vw - 40px));height:min(600px,calc(100vh - 110px));border:1px solid #e0e4e2;border-radius:16px;background:#f7f8f7;box-shadow:0 16px 48px rgba(23,32,29,.2)";
      frame.hidden = true;
      document.body.append(frame);
    }
    frame.hidden = !frame.hidden;
    button.textContent = frame.hidden ? "Chat with us" : "Close chat";
    button.setAttribute("aria-expanded", String(!frame.hidden));
  });
  document.body.append(button);
})();
