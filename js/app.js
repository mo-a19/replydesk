/* ReplyDesk app — vanilla JS, localStorage state, demo AI via RD.decide(). */
(function () {
  "use strict";
  var KEY = "replydesk_state_v1";
  var state = load();
  var role = "customer";
  var page = "dashboard";
  var inboxFilter = "all";
  var selectedConvId = null;
  var widgetOpen = false;
  var widgetGreeted = false;

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var s = JSON.parse(raw); if (s && s.version === 1) { if (s.settings && ["#0b6b7a","#095a67","#12805c","#b7791f","#c0392b","#17201d"].indexOf(String(s.settings.widgetColor).toLowerCase()) === -1) s.settings.widgetColor = "#0b6b7a"; return s; } }
    } catch (e) { /* fall through to seed */ }
    return RD.seedState();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
  }
  function $(sel) { return document.querySelector(sel); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function uid(p) { return p + Math.random().toString(36).slice(2, 9); }
  function fmtTime(ts) {
    var d = new Date(ts), nowD = new Date();
    var sameDay = d.toDateString() === nowD.toDateString();
    return (sameDay ? "" : d.toLocaleDateString() + " ") +
      d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  function toast(text) {
    var t = $("#toast"); t.textContent = text; t.hidden = false;
    clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; }, 3400);
  }
  function teamName(id) {
    var m = state.team.filter(function (x) { return x.id === id; })[0];
    return m ? m.name : "Unassigned";
  }
  function plan() {
    return RD.PLANS.filter(function (p) { return p.id === state.plan; })[0] || RD.PLANS[1];
  }
  function usage() { return state.usageBase + state.conversations.length; }

  /* ================= Landing ================= */
  var FAQS = [
    ["How does the AI know my business?", "You add your help documents, Q&A pairs and website link. ReplyDesk indexes them and answers only from that knowledge, citing the source every time. In this demo the AI searches the sample knowledge base in your browser; production uses embeddings with OpenAI or Claude."],
    ["What happens when the AI is unsure?", "It says so honestly and hands the conversation to a human with the full transcript and a summary. You set the confidence threshold, and topics like refunds or legal questions can always go to a human."],
    ["Can I teach it new answers?", "Yes. Every question it could not answer lands in the Unanswered queue. Add the answer once and it replies correctly from then on."],
    ["How do I install it?", "Paste one script snippet on your website — Shopify, WordPress or custom code. Pick your colour, position and greeting in the widget customiser first."],
    ["Does it need training first?", "No model training. You add your documents, Q&A pairs or website link, ReplyDesk indexes them, and it answers from that knowledge. Unanswered questions can be taught once in the Unanswered queue."],
    ["Can it read my website?", "Yes. Paste a public website link in Add website and ReplyDesk fetches that page plus up to 9 linked pages on the same site, indexes the text, and cites the exact page URL. Login or paywalled pages cannot be read; paste the text instead."],
    ["When does a human take over?", "When confidence is below your threshold, the topic is on your guardrail list (for example refunds or legal), the customer is angry, or they ask for a human. The agent gets the full transcript and an AI summary."],
    ["Which languages does it support?", "The demo is seeded in English. In production the same knowledge base can answer in the customer's language with a multilingual model, while citations still point to your source pages."],
    ["Is this demo real data?", "No. Northwind Outfitters is fictional, payments are simulated, and everything is stored only in your browser. Use Reset demo data in the admin side to start again."]
  ];

  function renderLanding() {
    $("#pricingCards").innerHTML = RD.PLANS.map(function (p) {
      var popular = p.id === "growth";
      return '<article class="card price-card' + (popular ? " popular" : "") + '">' +
        (popular ? '<span class="badge badge-teal">Most popular</span>' : "") +
        "<h3>" + esc(p.name) + '</h3><p class="price">$' + p.price + "<small>/month</small></p><ul>" +
        p.features.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" +
        '<button class="btn ' + (popular ? "btn-primary" : "btn-ghost") + '" data-plan-cta="' + p.id + '">Start with ' + esc(p.name) + "</button></article>";
    }).join("");
    document.querySelectorAll("[data-plan-cta]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.plan = b.getAttribute("data-plan-cta"); save();
        toast("Demo: " + plan().name + " plan selected (simulated — no payment taken).");
        setRole("admin"); page = "plans"; renderApp();
      });
    });
    $("#faqList").innerHTML = FAQS.map(function (f, i) {
      return '<div class="faq-item"><button data-faq="' + i + '">' + esc(f[0]) +
        '<span aria-hidden="true">+</span></button><div class="faq-body" hidden>' + esc(f[1]) + "</div></div>";
    }).join("");
    document.querySelectorAll("[data-faq]").forEach(function (b) {
      b.addEventListener("click", function () {
        var body = b.nextElementSibling;
        body.hidden = !body.hidden;
        b.querySelector("span").textContent = body.hidden ? "+" : "−";
      });
    });
  }

  /* ================= Role / shell ================= */
  var NAV = {
    agent: [["inbox", "Inbox"], ["tickets", "Tickets"], ["playground", "Test the AI"]],
    admin: [["dashboard", "Dashboard"], ["inbox", "Inbox"], ["tickets", "Tickets"],
      ["knowledge", "Knowledge Base"], ["unanswered", "Unanswered"], ["playground", "Test the AI"],
      ["widget", "Widget"], ["team", "Team"], ["plans", "Plans & Billing"], ["settings", "AI Settings"]]
  };

  function setRole(r) {
    role = r;
    closeWidget();
    document.body.setAttribute("data-role", r);
    document.querySelectorAll(".role-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-role") === r);
    });
    var isCustomer = r === "customer";
    $("#landingView").hidden = !isCustomer;
    $("#appView").hidden = isCustomer;
    $("#topNav").style.visibility = isCustomer ? "visible" : "hidden";
    if (!isCustomer) {
      var pages = NAV[r].map(function (n) { return n[0]; });
      if (pages.indexOf(page) === -1) page = pages[0];
      $("#sideTitle").textContent = r === "admin" ? "Admin workspace" : "Agent workspace";
      renderApp();
    }
    window.scrollTo(0, 0);
  }

  function needsHumanCount() {
    return state.conversations.filter(function (c) { return c.status === "needs-human"; }).length;
  }

  function renderNav() {
    $("#sideNav").innerHTML = NAV[role].map(function (n) {
      var badge = "";
      if (n[0] === "inbox" && needsHumanCount()) badge = '<span class="count">' + needsHumanCount() + " need human</span>";
      if (n[0] === "unanswered" && state.unanswered.length) badge = '<span class="count">' + state.unanswered.length + "</span>";
      return '<button data-page="' + n[0] + '" class="' + (page === n[0] ? "active" : "") + '">' +
        esc(n[1]) + badge + "</button>";
    }).join("");
    document.querySelectorAll("#sideNav [data-page]").forEach(function (b) {
      b.addEventListener("click", function () { page = b.getAttribute("data-page"); renderApp(); });
    });
  }

  function renderApp() {
    renderNav();
    var main = $("#appMain");
    var views = { dashboard: viewDashboard, inbox: viewInbox, tickets: viewTickets,
      knowledge: viewKnowledge, unanswered: viewUnanswered, playground: viewPlayground,
      widget: viewWidget, team: viewTeam, plans: viewPlans, settings: viewSettings };
    (views[page] || viewDashboard)(main);
  }

  /* ================= Chat widget ================= */
  function activeConv() {
    return state.conversations.filter(function (c) { return c.id === state.activeConversationId; })[0] || null;
  }
  function ensureConv() {
    var c = activeConv();
    if (c && c.status !== "resolved") return c;
    c = { id: uid("c"), customer: "You (demo visitor)", email: "", status: "open",
      handledBy: "ai", assignee: null, priority: "normal", tags: [], notes: [],
      csat: null, ticket: null, sentiment: "neutral", createdAt: Date.now(),
      slaDue: Date.now() + 2 * 3600 * 1000, summary: "Live demo conversation from the widget.",
      messages: [] };
    state.conversations.unshift(c);
    state.activeConversationId = c.id;
    save();
    return c;
  }

  function applyWidgetStyle() {
    var s = state.settings;
    var grad = s.widgetColor || "#0b6b7a";
    $("#widgetBubble").style.background = grad;
    document.querySelector(".widget-head").style.background = grad;
    $("#widgetBubble").classList.toggle("left", s.widgetPosition === "left");
    $("#widgetPanel").classList.toggle("left", s.widgetPosition === "left");
    $("#widgetBizName").textContent = s.businessName;
  }

  function openWidget(prefill) {
    widgetOpen = true;
    $("#widgetPanel").hidden = false;
    $("#widgetBubble").setAttribute("aria-expanded", "true");
    $("#widgetBubble").setAttribute("aria-label", "Close chat");
    $("#widgetBadge").hidden = true;
    if (!widgetGreeted) {
      widgetGreeted = true;
      addWidgetBubble("ai", state.settings.widgetGreeting + " " + state.settings.greeting);
    }
    renderWidgetHistory();
    renderSuggested();
    if (prefill) { $("#widgetText").value = prefill; }
    $("#widgetText").focus();
  }
  function closeWidget() {
    widgetOpen = false;
    $("#widgetPanel").hidden = true;
    var bubble = $("#widgetBubble");
    bubble.setAttribute("aria-expanded", "false");
    bubble.setAttribute("aria-label", "Open chat");
  }

  function sourceLine(sources) {
    if (!sources || !sources.length) return "";
    return '<span class="source-line">From: ' + sources.map(function (s) {
      return s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + "</a>"
                   : esc(s.title);
    }).join(", ") + "</span>";
  }

  function bubbleHtml(m, forWidget) {
    var who = m.from === "customer" ? (forWidget ? "You" : "Customer")
      : m.from === "agent" ? (m.agentName || "Agent") : "ReplyDesk AI";
    return '<div class="bubble ' + m.from + '">' + esc(m.text) +
      (m.sources ? sourceLine(m.sources) : "") +
      (m.lowConfidence ? '<span class="source-line">Low confidence — closest match in the knowledge base.</span>' : "") +
      '<span class="meta">' + esc(who) + " · " + fmtTime(m.at) +
      (typeof m.confidence === "number" && m.from === "ai" ? " · confidence " + m.confidence + "%" : "") +
      "</span></div>";
  }

  function addWidgetBubble(from, text, extra) {
    var m = { from: from, text: text, at: Date.now() };
    if (extra) for (var k in extra) m[k] = extra[k];
    var body = $("#widgetBody");
    var div = document.createElement("div");
    div.innerHTML = bubbleHtml(m, true);
    body.appendChild(div.firstChild);
    body.scrollTop = body.scrollHeight;
    return m;
  }

  function renderWidgetHistory() {
    var c = activeConv();
    var body = $("#widgetBody");
    if (!c || !c.messages.length) return;
    body.innerHTML = "";
    addWidgetBubble("ai", state.settings.widgetGreeting + " " + state.settings.greeting);
    c.messages.forEach(function (m) {
      var div = document.createElement("div");
      div.innerHTML = bubbleHtml(m, true);
      body.appendChild(div.firstChild);
    });
    if (c.status === "resolved" && !c.csat) showCsat(c);
    body.scrollTop = body.scrollHeight;
  }

  function renderSuggested() {
    var c = activeConv();
    var html = RD.SUGGESTED.map(function (q) {
      return '<button type="button" data-suggest="' + esc(q) + '">' + esc(q) + "</button>";
    }).join("");
    if (c && c.messages.length && c.status !== "resolved") {
      html += '<button type="button" data-widget-action="rate">End chat &amp; rate</button>';
    }
    if (c && c.status === "resolved") {
      html += '<button type="button" data-widget-action="new">Start a new chat</button>';
    }
    $("#widgetSuggested").innerHTML = html;
    document.querySelectorAll("[data-suggest]").forEach(function (b) {
      b.addEventListener("click", function () { sendCustomerMessage(b.getAttribute("data-suggest")); });
    });
    document.querySelectorAll("[data-widget-action]").forEach(function (b) {
      b.addEventListener("click", function () {
        var c2 = activeConv();
        if (b.getAttribute("data-widget-action") === "new") {
          state.activeConversationId = null; save();
          $("#widgetBody").innerHTML = "";
          addWidgetBubble("ai", state.settings.widgetGreeting + " " + state.settings.greeting);
          renderSuggested();
        } else if (c2) {
          c2.status = "resolved";
          if (c2.ticket) c2.ticket.status = "resolved";
          save(); renderSuggested(); showCsat(c2);
          if (role !== "customer") renderApp();
        }
      });
    });
  }

  function showCsat(c) {
    if (document.querySelector(".csat-box")) return;
    var body = $("#widgetBody");
    var box = document.createElement("div");
    box.className = "bubble ai csat-box";
    box.innerHTML = "How was your experience?<div class=\"csat\">" +
      [1, 2, 3, 4, 5].map(function (n) {
        return '<button type="button" data-csat="' + n + '" aria-label="' + n + ' stars">★</button>';
      }).join("") + "</div>";
    body.appendChild(box);
    body.scrollTop = body.scrollHeight;
    box.querySelectorAll("[data-csat]").forEach(function (b) {
      b.addEventListener("click", function () {
        var n = parseInt(b.getAttribute("data-csat"), 10);
        c.csat = n; save();
        box.querySelectorAll("[data-csat]").forEach(function (x) {
          x.classList.toggle("on", parseInt(x.getAttribute("data-csat"), 10) <= n);
        });
        addWidgetBubble("ai", "Thank you for the " + n + "-star rating. It helps us improve.");
        if (role !== "customer") renderApp();
      });
    });
  }

  function recordUnanswered(question) {
    var key = question.trim().toLowerCase();
    var found = state.unanswered.filter(function (u) { return u.question.trim().toLowerCase() === key; })[0];
    if (found) { found.count++; found.lastAt = Date.now(); }
    else state.unanswered.unshift({ id: uid("u"), question: question.trim(), count: 1, lastAt: Date.now() });
  }

  function handoff(c, reason, customerText) {
    c.status = "needs-human"; c.handledBy = "human";
    c.sentiment = RD.sentimentOf(customerText);
    if (reason === "angry" || reason.indexOf("guardrail") === 0) c.priority = "high";
    if (!c.ticket) {
      state.counters.ticketSeq++;
      c.ticket = { number: "RD-" + state.counters.ticketSeq, status: "open" };
    }
    c.summary = "Handed to a human (" + reason.replace(/-/g, " ") + "). Customer said: “" +
      customerText.slice(0, 140) + "”";
    var empathy = reason === "angry"
      ? "I'm really sorry — that is not the experience we want for you. I'm bringing in a human agent right now who can sort this properly."
      : reason.indexOf("guardrail") === 0
        ? "I understand — that topic is handled by a human on our team so nothing goes wrong. I've passed this conversation to an agent with everything you've told me."
        : "Of course — I've passed this conversation to a human agent with the full transcript.";
    var m = { from: "ai", text: empathy + " Your ticket number is " + c.ticket.number + ".",
      at: Date.now(), handoff: reason };
    c.messages.push(m);
    save();
    addWidgetBubble("ai", m.text);
    if (!c.email) showTicketEmailForm(c);
    renderSuggested();
    if (role !== "customer") renderApp();
  }

  function showTicketEmailForm(c) {
    var body = $("#widgetBody");
    var box = document.createElement("div");
    box.className = "bubble ai";
    box.innerHTML = "Leave your email and we'll reply on ticket " + esc(c.ticket.number) +
      ' even if you close this chat.<form class="row" style="margin-top:.5rem">' +
      '<input type="email" required placeholder="you@example.com" style="flex:1;min-width:140px;padding:.45rem .7rem;border:1px solid var(--line);border-radius:8px">' +
      '<button class="btn btn-primary btn-small" type="submit">Save email</button></form>';
    body.appendChild(box);
    body.scrollTop = body.scrollHeight;
    box.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      c.email = box.querySelector("input").value.trim(); save();
      box.innerHTML = "Saved — we'll email " + esc(c.email) + " about ticket " + esc(c.ticket.number) + ".";
      if (role !== "customer") renderApp();
    });
  }

  function tonePrefix() {
    if (state.settings.tone === "friendly") return "Happy to help! ";
    if (state.settings.tone === "concise") return "";
    return "";
  }

  function sendCustomerMessage(text) {
    text = String(text || "").trim();
    if (!text) return;
    var c = ensureConv();
    c.messages.push({ from: "customer", text: text, at: Date.now() });
    c.sentiment = RD.sentimentOf(text);
    save();
    addWidgetBubble("customer", text);
    $("#widgetText").value = "";

    var body = $("#widgetBody");
    var typing = document.createElement("div");
    typing.className = "typing"; typing.innerHTML = "<i></i><i></i><i></i>";
    body.appendChild(typing); body.scrollTop = body.scrollHeight;

    setTimeout(function () {
      typing.remove();
      var d = RD.decide(text, state);
      if (d.type === "answer") {
        var m = { from: "ai", text: tonePrefix() + d.answer, at: Date.now(),
          sources: d.sources, confidence: d.confidence, lowConfidence: !!d.lowConfidence };
        c.messages.push(m); save();
        addWidgetBubble("ai", m.text, m);
      } else if (d.type === "handoff") {
        handoff(c, d.reason, text);
        return;
      } else {
        recordUnanswered(text);
        var fm = { from: "ai", at: Date.now(), confidence: d.confidence,
          text: state.settings.fallback + " I've noted your question so the team can teach me. " +
            "Would you like a human agent to help instead?" };
        c.messages.push(fm); save();
        addWidgetBubble("ai", fm.text, fm);
        var actions = document.createElement("div");
        actions.className = "row"; actions.style.alignSelf = "flex-start";
        actions.innerHTML = '<button class="btn btn-primary btn-small" type="button">Talk to a human</button>';
        actions.querySelector("button").addEventListener("click", function () {
          actions.remove(); handoff(c, "human-request", text);
        });
        body.appendChild(actions); body.scrollTop = body.scrollHeight;
      }
      renderSuggested();
      if (role !== "customer") renderApp();
    }, 750);
  }

  /* ================= Dashboard / analytics ================= */
  function stats() {
    var convs = state.conversations;
    var histTotal = state.history.reduce(function (a, h) { return a + h.conversations; }, 0);
    var histResolved = state.history.reduce(function (a, h) { return a + h.resolved; }, 0);
    var histHandoffs = state.history.reduce(function (a, h) { return a + h.handoffs; }, 0);
    var aiResolved = convs.filter(function (c) { return c.status === "resolved" && c.handledBy === "ai"; }).length;
    var handoffs = convs.filter(function (c) { return c.handledBy === "human"; }).length;
    var rated = convs.filter(function (c) { return c.csat; });
    var csat = rated.length ? (rated.reduce(function (a, c) { return a + c.csat; }, 0) / rated.length) : 0;
    var total = histTotal + convs.length;
    return {
      total: total,
      resolutionRate: Math.round(100 * (histResolved + aiResolved) / Math.max(total, 1)),
      handoffs: histHandoffs + handoffs,
      csat: csat ? csat.toFixed(1) : "—",
      needsHuman: needsHumanCount(),
      unanswered: state.unanswered.length
    };
  }

  function topQuestions() {
    var counts = {};
    state.conversations.forEach(function (c) {
      var first = c.messages.filter(function (m) { return m.from === "customer"; })[0];
      if (first) counts[first.text] = (counts[first.text] || 0) + 1;
    });
    return Object.keys(counts).map(function (q) { return { q: q, n: counts[q] }; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 5);
  }

  function viewDashboard(main) {
    var s = stats();
    var maxBar = Math.max.apply(null, state.history.map(function (h) { return h.conversations; }));
    var liveToday = state.conversations.filter(function (c) {
      return new Date(c.createdAt).toDateString() === new Date().toDateString();
    }).length;
    main.innerHTML =
      "<h2>Dashboard</h2><p class=\"page-sub\">How " + esc(state.settings.businessName) +
      " support is doing. Numbers move as real demo conversations happen — try the chat widget.</p>" +
      '<div class="grid4">' +
      statCard(s.total, "Conversations (7 days + live)") +
      statCard(s.resolutionRate + "%", "AI resolution rate") +
      statCard(s.handoffs, "Human handoffs") +
      statCard(s.csat + " ★", "Average CSAT") +
      "</div>" +
      '<div class="grid2">' +
      '<div class="card"><h3>Conversations by day</h3><div class="chart">' +
      state.history.map(function (h, i) {
        var v = h.conversations + (i === state.history.length - 1 ? liveToday : 0);
        return '<div class="bar-wrap"><span class="bar-lbl">' + v + '</span>' +
          '<div class="bar" style="height:' + Math.round(100 * v / (maxBar + liveToday + 1)) + '%"></div>' +
          '<span class="bar-lbl">' + h.day + "</span></div>";
      }).join("") + "</div>" +
      '<p class="demo-note">Today includes ' + liveToday + " live demo conversation(s).</p></div>" +
      '<div class="card"><h3>Needs attention</h3>' +
      '<p><span class="badge badge-amber">' + s.needsHuman + " conversations</span> waiting for a human</p>" +
      '<p><span class="badge badge-teal">' + s.unanswered + " unanswered questions</span> to teach the AI</p>" +
      '<div class="row"><button class="btn btn-primary btn-small" data-go="inbox">Open inbox</button>' +
      (role === "admin" ? '<button class="btn btn-ghost btn-small" data-go="unanswered">Teach the AI</button>' : "") +
      "</div></div></div>" +
      '<div class="grid2" style="margin-top:1rem">' +
      '<div class="card"><h3>Top questions</h3>' +
      (topQuestions().length ? "<table>" + topQuestions().map(function (t) {
        return "<tr><td>" + esc(t.q) + "</td><td><strong>" + t.n + "</strong></td></tr>";
      }).join("") + "</table>" : '<p class="demo-note">No questions yet.</p>') + "</div>" +
      '<div class="card"><h3>Knowledge gaps</h3>' +
      (state.unanswered.length ? "<table>" + state.unanswered.slice(0, 5).map(function (u) {
        return "<tr><td>" + esc(u.question) + "</td><td><strong>×" + u.count + "</strong></td></tr>";
      }).join("") + "</table>" : '<p class="demo-note">No gaps — the AI can answer everything asked so far.</p>') +
      "</div></div>";
    main.querySelectorAll("[data-go]").forEach(function (b) {
      b.addEventListener("click", function () { page = b.getAttribute("data-go"); renderApp(); });
    });
  }
  function statCard(num, lbl) {
    return '<div class="card stat"><div class="num">' + esc(num) + '</div><div class="lbl">' + esc(lbl) + "</div></div>";
  }

  /* ================= Inbox ================= */
  function statusBadge(c) {
    if (c.status === "resolved") return '<span class="badge badge-green">Resolved</span>';
    if (c.status === "needs-human") return '<span class="badge badge-amber">Needs human</span>';
    return '<span class="badge badge-teal">AI handling</span>';
  }
  function filteredConvs() {
    return state.conversations.filter(function (c) {
      if (inboxFilter === "ai") return c.status === "open" && c.handledBy === "ai";
      if (inboxFilter === "human") return c.status === "needs-human";
      if (inboxFilter === "resolved") return c.status === "resolved";
      if (inboxFilter === "mine") return c.assignee === "t2";
      if (inboxFilter === "unassigned") return !c.assignee && c.status !== "resolved";
      return true;
    });
  }

  function viewInbox(main) {
    var filters = [["all", "All"], ["ai", "AI handling"], ["human", "Needs human"],
      ["resolved", "Resolved"], ["mine", "Mine (Jordan)"], ["unassigned", "Unassigned"]];
    var list = filteredConvs();
    if (!selectedConvId || !state.conversations.some(function (c) { return c.id === selectedConvId; })) {
      selectedConvId = list.length ? list[0].id : null;
    }
    var sel = state.conversations.filter(function (c) { return c.id === selectedConvId; })[0];
    main.innerHTML =
      "<h2>Inbox</h2><p class=\"page-sub\">Every conversation, with AI summaries and suggested replies. " +
      "Replies you send appear in the customer's chat widget.</p>" +
      '<div class="field" style="max-width:340px"><input type="text" id="inboxSearch" placeholder="Search name or message…"></div>' +
      '<div class="tabs">' + filters.map(function (f) {
        return '<button data-filter="' + f[0] + '" class="' + (inboxFilter === f[0] ? "active" : "") + '">' + f[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="inbox-layout"><div id="convList"></div><div id="convDetail">' +
      (sel ? convDetailHtml(sel) : '<div class="empty">No conversation selected.</div>') +
      "</div></div>";

    function renderList() {
      var q = ($("#inboxSearch").value || "").toLowerCase();
      var items = filteredConvs().filter(function (c) {
        return !q || c.customer.toLowerCase().indexOf(q) !== -1 ||
          c.messages.some(function (m) { return m.text.toLowerCase().indexOf(q) !== -1; });
      });
      $("#convList").innerHTML = items.length ? items.map(function (c) {
        var last = c.messages[c.messages.length - 1];
        return '<button class="conv-item' + (c.id === selectedConvId ? " active" : "") + '" data-conv="' + c.id + '">' +
          '<span class="who">' + esc(c.customer) + statusBadge(c) + "</span>" +
          '<span class="preview">' + esc(last ? last.text : "") + "</span>" +
          '<span class="row" style="margin-top:.35rem">' +
          (c.priority === "high" ? '<span class="badge badge-red">High priority</span>' : "") +
          (c.sentiment === "angry" ? '<span class="badge badge-red">Angry</span>' : "") +
          (c.ticket ? '<span class="badge badge-grey">' + esc(c.ticket.number) + "</span>" : "") +
          '<span class="demo-note">' + fmtTime(c.createdAt) + "</span></span></button>";
      }).join("") : '<div class="empty">No conversations match.</div>';
      document.querySelectorAll("[data-conv]").forEach(function (b) {
        b.addEventListener("click", function () {
          selectedConvId = b.getAttribute("data-conv"); viewInbox(main);
        });
      });
    }
    renderList();
    $("#inboxSearch").addEventListener("input", renderList);
    main.querySelectorAll("[data-filter]").forEach(function (b) {
      b.addEventListener("click", function () { inboxFilter = b.getAttribute("data-filter"); viewInbox(main); });
    });
    if (sel) wireConvDetail(main, sel);
  }

  function suggestedReply(c) {
    var lastCustomer = c.messages.filter(function (m) { return m.from === "customer"; }).pop();
    if (!lastCustomer) return "";
    var d = RD.decide(lastCustomer.text, state);
    if (d.type === "answer") return d.answer;
    if (c.tags.indexOf("refund") !== -1) {
      return "I'm sorry your jacket arrived damaged. I've started your refund to the original payment method — it lands within 5 to 10 business days, and you don't need to return the faulty item.";
    }
    return "Thanks for your patience — I'm looking into this now and will update you here shortly.";
  }

  function convDetailHtml(c) {
    return '<div class="card"><div class="row" style="justify-content:space-between">' +
      "<h3 style=\"margin:0\">" + esc(c.customer) + "</h3>" + statusBadge(c) + "</div>" +
      '<p class="demo-note">' + esc(c.email || "No email yet") + " · " +
      (c.ticket ? "Ticket " + esc(c.ticket.number) + " · " : "") +
      "SLA due " + fmtTime(c.slaDue) + (c.csat ? " · CSAT " + c.csat + "★" : "") + "</p>" +
      '<p><strong>AI summary:</strong> ' + esc(c.summary || "—") + "</p>" +
      '<div class="transcript">' + c.messages.map(function (m) { return bubbleHtml(m, false); }).join("") + "</div>" +
      '<div class="field"><label>Suggested reply <span class="hint">(edit before sending)</span></label>' +
      '<textarea id="replyBox">' + esc(suggestedReply(c)) + "</textarea></div>" +
      '<div class="row"><button class="btn btn-primary btn-small" id="sendReply">Send reply</button>' +
      '<select id="savedReplySel"><option value="">Saved replies…</option>' +
      state.savedReplies.map(function (s) { return '<option value="' + s.id + '">' + esc(s.title) + "</option>"; }).join("") +
      "</select>" +
      (c.status === "resolved"
        ? '<button class="btn btn-ghost btn-small" id="reopenBtn">Reopen</button>'
        : '<button class="btn btn-ghost btn-small" id="resolveBtn">Resolve</button>') +
      "</div>" +
      '<div class="grid2" style="margin-top:1rem">' +
      '<div class="field"><label>Assignee</label><select id="assigneeSel"><option value="">Unassigned</option>' +
      state.team.map(function (t) {
        return '<option value="' + t.id + '"' + (c.assignee === t.id ? " selected" : "") + ">" +
          esc(t.name) + " (" + esc(t.status) + ")</option>";
      }).join("") + "</select></div>" +
      '<div class="field"><label>Tags</label><div>' +
      c.tags.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") +
      '</div><div class="row" style="margin-top:.4rem"><input type="text" id="tagInput" placeholder="Add tag" style="flex:1;padding:.45rem .7rem;border:1px solid var(--line);border-radius:8px">' +
      '<button class="btn btn-ghost btn-small" id="addTagBtn">Add</button></div></div></div>' +
      '<div class="field"><label>Internal notes <span class="hint">(customer never sees these)</span></label>' +
      (c.notes.length ? c.notes.map(function (n) {
        return '<p class="demo-note">• ' + esc(n.text) + " — " + fmtTime(n.at) + "</p>";
      }).join("") : '<p class="demo-note">No notes yet.</p>') +
      '<div class="row"><input type="text" id="noteInput" placeholder="Add a note…" style="flex:1;padding:.45rem .7rem;border:1px solid var(--line);border-radius:8px">' +
      '<button class="btn btn-ghost btn-small" id="addNoteBtn">Add note</button></div></div></div>';
  }

  function wireConvDetail(main, c) {
    $("#sendReply").addEventListener("click", function () {
      var text = $("#replyBox").value.trim();
      if (!text) { toast("Write a reply first."); return; }
      var agent = state.team.filter(function (t) { return t.id === (c.assignee || "t2"); })[0];
      c.messages.push({ from: "agent", text: text, at: Date.now(),
        agentName: agent ? agent.name : "Agent" });
      if (c.status === "needs-human") c.status = "open";
      c.handledBy = "human";
      save();
      toast("Reply sent — it appears in the customer's chat widget.");
      if (c.id === state.activeConversationId) {
        if (widgetOpen) renderWidgetHistory();
        else $("#widgetBadge").hidden = false;
      }
      viewInbox(main); renderNav();
    });
    $("#savedReplySel").addEventListener("change", function (e) {
      var s = state.savedReplies.filter(function (x) { return x.id === e.target.value; })[0];
      if (s) $("#replyBox").value = s.text;
    });
    var resolveBtn = $("#resolveBtn"), reopenBtn = $("#reopenBtn");
    if (resolveBtn) resolveBtn.addEventListener("click", function () {
      c.status = "resolved";
      if (c.ticket) c.ticket.status = "resolved";
      save(); toast("Conversation resolved. The customer can now leave a CSAT rating.");
      if (c.id === state.activeConversationId && widgetOpen) { renderWidgetHistory(); renderSuggested(); }
      viewInbox(main); renderNav();
    });
    if (reopenBtn) reopenBtn.addEventListener("click", function () {
      c.status = "needs-human";
      if (c.ticket) c.ticket.status = "open";
      save(); viewInbox(main); renderNav();
    });
    $("#assigneeSel").addEventListener("change", function (e) {
      c.assignee = e.target.value || null;
      if (c.ticket && c.status !== "resolved") c.ticket.status = c.assignee ? "pending" : "open";
      save(); toast(c.assignee ? "Assigned to " + teamName(c.assignee) + "." : "Unassigned.");
      renderNav();
    });
    $("#addTagBtn").addEventListener("click", function () {
      var v = $("#tagInput").value.trim().toLowerCase();
      if (v && c.tags.indexOf(v) === -1) { c.tags.push(v); save(); viewInbox(main); }
    });
    $("#addNoteBtn").addEventListener("click", function () {
      var v = $("#noteInput").value.trim();
      if (v) { c.notes.push({ text: v, at: Date.now() }); save(); viewInbox(main); }
    });
  }

  /* ================= Tickets ================= */
  function viewTickets(main) {
    var tickets = state.conversations.filter(function (c) { return c.ticket; });
    var cols = [["open", "Open"], ["pending", "Pending"], ["resolved", "Resolved"]];
    main.innerHTML = "<h2>Tickets</h2><p class=\"page-sub\">Handed-off conversations become tickets with SLA timers. Overdue tickets are flagged red.</p>" +
      '<div class="kanban">' + cols.map(function (col) {
        var items = tickets.filter(function (c) { return c.ticket.status === col[0]; });
        return "<div><h3>" + col[1] + " (" + items.length + ")</h3>" +
          (items.length ? items.map(function (c) {
            var overdue = col[0] !== "resolved" && c.slaDue < Date.now();
            return '<div class="ticket-card' + (overdue ? " overdue" : "") + '">' +
              '<div class="row" style="justify-content:space-between"><strong>' + esc(c.ticket.number) + "</strong>" +
              (overdue ? '<span class="badge badge-red">Overdue</span>'
                : '<span class="badge badge-grey">SLA ' + fmtTime(c.slaDue) + "</span>") + "</div>" +
              "<p style=\"margin:.35rem 0\">" + esc(c.customer) + "</p>" +
              '<p class="demo-note" style="margin:0">' + esc(c.summary || "") + "</p>" +
              '<p class="demo-note">Assignee: ' + esc(teamName(c.assignee)) + " · Priority: " + esc(c.priority) + "</p>" +
              '<button class="btn btn-ghost btn-small" data-open-conv="' + c.id + '">Open conversation</button></div>';
          }).join("") : '<div class="empty">Nothing here.</div>') + "</div>";
      }).join("") + "</div>";
    main.querySelectorAll("[data-open-conv]").forEach(function (b) {
      b.addEventListener("click", function () {
        selectedConvId = b.getAttribute("data-open-conv"); inboxFilter = "all";
        page = "inbox"; renderApp();
      });
    });
  }

  /* ================= Knowledge base ================= */
  function chunkCount(doc) { return RD.chunkText(doc.body).length; }

  function viewKnowledge(main) {
    main.innerHTML =
      "<h2>Knowledge Base</h2><p class=\"page-sub\">Everything the AI is allowed to answer from. " +
      "Add documents, Q&amp;A pairs, or your website — answers cite these sources.</p>" +
      '<div class="grid2">' +
      '<div class="card"><h3>Add your website</h3>' +
      '<p class="demo-note">ReplyDesk fetches the page (and up to 9 linked pages on the same site) ' +
      "through a small server function, indexes the text, and cites the exact page URL in answers. " +
      "This works once the site is deployed on Netlify.</p>" +
      '<form id="crawlForm"><div class="field"><label>Website link</label>' +
      '<input type="url" id="crawlUrl" placeholder="https://your-business.com/help" required></div>' +
      '<button class="btn btn-primary" id="crawlBtn" type="submit">Add website</button></form>' +
      '<div id="crawlResult" style="margin-top:.8rem"></div></div>' +
      '<div class="card"><h3>Add a document</h3>' +
      '<form id="docForm"><div class="field"><label>Title</label>' +
      '<input type="text" id="docTitle" placeholder="e.g. Delivery information" required></div>' +
      '<div class="field"><label>Paste the text</label>' +
      '<textarea id="docBody" placeholder="Paste help text, policies, FAQs…" required></textarea></div>' +
      '<button class="btn btn-primary" type="submit">Add &amp; index document</button></form></div>' +
      "</div>" +
      '<div class="card" style="margin-top:1rem"><h3>Add a Q&amp;A pair</h3>' +
      '<p class="demo-note">Q&amp;A pairs override document answers — perfect for exact wording.</p>' +
      '<form id="qaForm"><div class="grid2">' +
      '<div class="field"><label>Question</label><input type="text" id="qaQ" required placeholder="Do you offer gift wrapping?"></div>' +
      '<div class="field"><label>Answer</label><input type="text" id="qaA" required placeholder="Yes — gift wrapping is free…"></div>' +
      '</div><button class="btn btn-primary" type="submit">Add Q&amp;A</button></form>' +
      (state.qas.length ? "<table style=\"margin-top:1rem\"><tr><th>Question</th><th>Answer</th><th></th></tr>" +
        state.qas.map(function (q) {
          return "<tr><td>" + esc(q.question) + "</td><td>" + esc(q.answer) + "</td>" +
            '<td><button class="btn btn-danger btn-small" data-del-qa="' + q.id + '">Delete</button></td></tr>';
        }).join("") + "</table>" : "") +
      "</div>" +
      '<h3 style="margin-top:1.4rem">Sources (' + state.docs.length + ")</h3>" +
      state.docs.map(function (d) {
        return '<div class="doc-row"><div><strong>' + esc(d.title) + "</strong> " +
          '<span class="badge ' + (d.status === "indexed" ? "badge-green" : "badge-amber") + '">' + esc(d.status) + "</span> " +
          '<span class="badge badge-grey">' + esc(d.type) + "</span>" +
          (d.url ? '<p><a href="' + esc(d.url) + '" target="_blank" rel="noopener">' + esc(d.url) + "</a></p>" : "") +
          "<p>" + chunkCount(d) + " chunks · updated " + fmtTime(d.updatedAt) + "</p>" +
          '<p>' + esc(d.body.slice(0, 160)) + "…</p></div>" +
          '<div class="row"><button class="btn btn-ghost btn-small" data-reindex="' + d.id + '">Re-index</button>' +
          '<button class="btn btn-danger btn-small" data-del-doc="' + d.id + '">Delete</button></div></div>';
      }).join("");

    $("#docForm").addEventListener("submit", function (e) {
      e.preventDefault();
      state.docs.unshift({ id: uid("d"), title: $("#docTitle").value.trim(), type: "document",
        status: "indexed", updatedAt: Date.now(), body: $("#docBody").value.trim() });
      save(); toast("Document indexed — ask the AI about it in Test the AI or the chat widget.");
      viewKnowledge(main);
    });
    $("#qaForm").addEventListener("submit", function (e) {
      e.preventDefault();
      state.qas.unshift({ id: uid("q"), question: $("#qaQ").value.trim(),
        answer: $("#qaA").value.trim(), createdAt: Date.now() });
      save(); toast("Q&A added — the AI will use this exact answer.");
      viewKnowledge(main);
    });
    main.querySelectorAll("[data-del-qa]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.qas = state.qas.filter(function (q) { return q.id !== b.getAttribute("data-del-qa"); });
        save(); viewKnowledge(main);
      });
    });
    main.querySelectorAll("[data-del-doc]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.docs = state.docs.filter(function (d) { return d.id !== b.getAttribute("data-del-doc"); });
        save(); toast("Source deleted — the AI will no longer cite it."); viewKnowledge(main);
      });
    });
    main.querySelectorAll("[data-reindex]").forEach(function (b) {
      b.addEventListener("click", function () {
        var doc = state.docs.filter(function (d) { return d.id === b.getAttribute("data-reindex"); })[0];
        if (!doc) return;
        doc.status = "processing"; save(); viewKnowledge(main);
        setTimeout(function () {
          doc.status = "indexed"; doc.updatedAt = Date.now(); save();
          toast("Re-indexed “" + doc.title + "” (" + chunkCount(doc) + " chunks).");
          if (page === "knowledge" && role === "admin") viewKnowledge(main);
        }, 700);
      });
    });
    $("#crawlForm").addEventListener("submit", function (e) {
      e.preventDefault();
      crawlWebsite($("#crawlUrl").value.trim(), {
        btn: $("#crawlBtn"), box: $("#crawlResult"),
        onSuccess: function () { viewKnowledge(main); },
        onPaste: function (url) {
          $("#docTitle").value = "Website text from " + url;
          $("#docBody").focus();
          toast("Paste the page text here and click Add & index document.");
        },
        onSample: function () { viewKnowledge(main); }
      });
    });
  }

  function addWebsitePages(pages, typeLabel) {
    var added = 0;
    pages.forEach(function (p) {
      if (!p.text || p.text.trim().length < 40) return;
      state.docs.unshift({ id: uid("d"), title: p.title || p.url, type: typeLabel,
        status: "indexed", updatedAt: Date.now(), url: p.url, body: p.text.trim() });
      added++;
    });
    save();
    return added;
  }

  function crawlWebsite(url, opts) {
    opts = opts || {};
    var btn = opts.btn, box = opts.box;
    if (btn) { btn.disabled = true; btn.textContent = "Fetching website…"; }
    if (box) box.innerHTML = '<p class="demo-note">Asking the server to fetch ' + esc(url) + " …</p>";
    fetch("/.netlify/functions/crawl?url=" + encodeURIComponent(url))
      .then(function (res) {
        if (!res.ok) throw new Error("server returned " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data.pages || !data.pages.length) throw new Error("no readable pages found");
        var added = addWebsitePages(data.pages, "website");
        if (box) box.innerHTML = '<div class="empty" style="text-align:left"><strong>Website added.</strong>' +
          '<p class="demo-note">' + added + ' page(s) indexed from ' + esc(url) +
          '. Ask a question about it in the chat — answers cite the exact page.</p>' +
          '<div class="row"><button class="btn btn-primary btn-small" id="crawlAskBtn" type="button">Ask the AI</button>' +
          '<button class="btn btn-ghost btn-small" id="crawlAdminBtn" type="button">Open Knowledge Base</button></div></div>';
        toast("Website added: " + added + " page(s) indexed. Ask the AI about them.");
        var ask = box && box.querySelector("#crawlAskBtn");
        if (ask) ask.addEventListener("click", function () {
          setRole("customer");
          document.querySelector(".hero-wrap").scrollIntoView({ behavior: "smooth" });
          $("#heroChatText").focus();
        });
        var adm = box && box.querySelector("#crawlAdminBtn");
        if (adm) adm.addEventListener("click", function () { page = "knowledge"; setRole("admin"); });
        if (opts.onSuccess) opts.onSuccess(added);
        if (btn) { btn.disabled = false; btn.textContent = "Add website"; }
      })
      .catch(function (err) {
        if (btn) { btn.disabled = false; btn.textContent = "Add website"; }
        if (!box) return;
        box.innerHTML =
          '<div class="empty" style="text-align:left"><strong>Could not fetch that website here.</strong>' +
          "<p class=\"demo-note\">Reason: " + esc(err.message) + ". The website fetch runs in a small " +
          "server function, so it works once this site is deployed on Netlify — it cannot run from a " +
          "local file. Nothing was added, and no crawl was faked.</p>" +
          '<div class="row"><button class="btn btn-ghost btn-small" id="crawlPasteBtn" type="button">Paste the text instead</button>' +
          '<button class="btn btn-primary btn-small" id="crawlSampleBtn" type="button">Use sample website (fictional demo pages)</button></div></div>';
        box.querySelector("#crawlPasteBtn").addEventListener("click", function () {
          if (opts.onPaste) opts.onPaste(url);
        });
        box.querySelector("#crawlSampleBtn").addEventListener("click", function () {
          var added = addWebsitePages(RD.SAMPLE_WEBSITE.pages, "sample website");
          box.innerHTML = '<div class="empty" style="text-align:left"><strong>Sample website added.</strong>' +
            '<p class="demo-note">' + added + ' fictional demo pages indexed and clearly labelled. ' +
            'Try asking the chat about Trail Points.</p></div>';
          toast("Sample website added (" + added + " fictional demo pages, clearly labelled). Try asking about Trail Points.");
          if (opts.onSample) opts.onSample(added);
        });
      });
  }

  /* ================= Unanswered / teach ================= */
  function viewUnanswered(main) {
    main.innerHTML =
      "<h2>Unanswered questions</h2><p class=\"page-sub\">Questions the AI could not answer. " +
      "Teach it once — it answers the same question forever after.</p>" +
      (state.unanswered.length ? state.unanswered.map(function (u) {
        return '<div class="card" style="margin-bottom:.8rem"><div class="row" style="justify-content:space-between">' +
          "<strong>" + esc(u.question) + '</strong><span class="badge badge-amber">asked ×' + u.count + "</span></div>" +
          '<p class="demo-note">Last asked ' + fmtTime(u.lastAt) + "</p>" +
          '<form data-teach="' + u.id + '"><div class="field"><label>Teach the AI this answer</label>' +
          '<textarea required placeholder="Write the correct answer in plain words…"></textarea></div>' +
          '<div class="row"><button class="btn btn-primary btn-small" type="submit">Teach the AI</button>' +
          '<button class="btn btn-ghost btn-small" type="button" data-dismiss="' + u.id + '">Dismiss</button></div></form></div>';
      }).join("") : '<div class="empty">Nothing unanswered — the AI can handle everything customers have asked. Ask it something new in the chat widget.</div>');
    main.querySelectorAll("[data-teach]").forEach(function (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var u = state.unanswered.filter(function (x) { return x.id === form.getAttribute("data-teach"); })[0];
        if (!u) return;
        state.qas.unshift({ id: uid("q"), question: u.question,
          answer: form.querySelector("textarea").value.trim(), createdAt: Date.now() });
        state.unanswered = state.unanswered.filter(function (x) { return x.id !== u.id; });
        save();
        toast("Taught. Ask the same question in the widget — the AI answers it now.");
        viewUnanswered(main); renderNav();
      });
    });
    main.querySelectorAll("[data-dismiss]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.unanswered = state.unanswered.filter(function (x) { return x.id !== b.getAttribute("data-dismiss"); });
        save(); viewUnanswered(main); renderNav();
      });
    });
  }

  /* ================= Playground ================= */
  function viewPlayground(main) {
    main.innerHTML =
      "<h2>Test the AI</h2><p class=\"page-sub\">Ask anything and see the answer, its sources and its confidence — " +
      "exactly what a customer would get. Current handoff threshold: <strong>" +
      state.settings.confidenceThreshold + "%</strong> (change it in AI Settings).</p>" +
      '<div class="card"><form id="playForm"><div class="field"><label>Your test question</label>' +
      '<input type="text" id="playQ" placeholder="e.g. How long does standard shipping take?" required></div>' +
      '<div class="row"><button class="btn btn-primary" type="submit">Ask the AI</button>' +
      RD.SUGGESTED.slice(0, 4).map(function (q) {
        return '<button class="btn btn-ghost btn-small" type="button" data-play-suggest="' + esc(q) + '">' + esc(q) + "</button>";
      }).join("") + "</div></form><div id=\"playResult\" style=\"margin-top:1rem\"></div></div>";
    function run(q) {
      var d = RD.decide(q, state);
      var verdict = d.type === "answer"
        ? '<span class="badge badge-green">Would answer</span>'
        : d.type === "handoff"
          ? '<span class="badge badge-amber">Would hand to a human (' + esc(d.reason.replace(/-/g, " ")) + ")</span>"
          : '<span class="badge badge-red">Would say it doesn\'t know + offer a human</span>';
      $("#playResult").innerHTML =
        '<div class="row">' + verdict +
        '<span class="badge badge-teal">Confidence ' + d.confidence + "%</span>" +
        '<span class="badge badge-grey">Threshold ' + state.settings.confidenceThreshold + "%</span></div>" +
        (d.answer ? '<div class="bubble ai" style="margin-top:.8rem">' + esc(d.answer) +
          sourceLine(d.sources) + "</div>"
          : '<p class="demo-note" style="margin-top:.8rem">' +
            (d.type === "fallback" ? esc(state.settings.fallback) : "A human agent receives the full transcript and an AI summary.") +
            "</p>") +
        (d.sources && d.sources.length && d.type === "fallback"
          ? '<p class="demo-note">Closest source (below threshold, not shown to customers): ' +
            esc(d.sources[0].title) + "</p>" : "");
    }
    $("#playForm").addEventListener("submit", function (e) {
      e.preventDefault(); run($("#playQ").value.trim());
    });
    main.querySelectorAll("[data-play-suggest]").forEach(function (b) {
      b.addEventListener("click", function () {
        $("#playQ").value = b.getAttribute("data-play-suggest");
        run(b.getAttribute("data-play-suggest"));
      });
    });
  }

  /* ================= Widget customiser ================= */
  var WIDGET_COLORS = ["#0b6b7a", "#095a67", "#12805c", "#b7791f", "#c0392b", "#17201d"];
  function viewWidget(main) {
    var s = state.settings;
    main.innerHTML =
      "<h2>Widget customiser</h2><p class=\"page-sub\">Changes apply to the real chat bubble on this page instantly.</p>" +
      '<div class="grid2"><div class="card">' +
      '<div class="field"><label>Colour</label><div class="swatches">' +
      WIDGET_COLORS.map(function (col) {
        return '<button type="button" class="swatch' + (s.widgetColor === col ? " active" : "") +
          '" data-color="' + col + '" style="background:' + col + '" aria-label="Colour ' + col + '"></button>';
      }).join("") + "</div></div>" +
      '<div class="field"><label>Position</label><select id="wPos">' +
      '<option value="right"' + (s.widgetPosition === "right" ? " selected" : "") + ">Bottom right</option>" +
      '<option value="left"' + (s.widgetPosition === "left" ? " selected" : "") + ">Bottom left</option>" +
      "</select></div>" +
      '<div class="field"><label>Greeting</label><input type="text" id="wGreeting" value="' + esc(s.widgetGreeting) + '"></div>' +
      '<div class="field"><label>Business name</label><input type="text" id="wBiz" value="' + esc(s.businessName) + '"></div>' +
      '<button class="btn btn-primary" id="wSave">Save widget settings</button>' +
      '<p class="demo-note">Then paste the install snippet from the landing page onto your website.</p></div>' +
      '<div class="card"><h3>Live preview</h3><div class="preview-widget">' +
      '<div class="preview-head" id="pvHead" style="background:' + s.widgetColor + ',#095a67)">' +
      esc(s.businessName) + '<div style="font-weight:400;font-size:.8rem;opacity:.85">AI assistant · answers instantly</div></div>' +
      '<div class="preview-body"><div class="preview-bubble" id="pvBubble">' +
      esc(s.widgetGreeting + " " + s.greeting) + "</div></div></div>" +
      '<button class="btn btn-ghost btn-small" id="pvOpen" style="margin-top:.8rem">Open the real widget</button></div></div>';
    main.querySelectorAll("[data-color]").forEach(function (b) {
      b.addEventListener("click", function () {
        s.widgetColor = b.getAttribute("data-color"); save(); applyWidgetStyle(); viewWidget(main);
      });
    });
    $("#wPos").addEventListener("change", function (e) {
      s.widgetPosition = e.target.value; save(); applyWidgetStyle();
      toast("Widget moved to bottom " + s.widgetPosition + ".");
    });
    $("#wSave").addEventListener("click", function () {
      s.widgetGreeting = $("#wGreeting").value.trim() || s.widgetGreeting;
      s.businessName = $("#wBiz").value.trim() || s.businessName;
      save(); applyWidgetStyle(); viewWidget(main);
      toast("Widget settings saved — open the chat bubble to see them.");
    });
    $("#pvOpen").addEventListener("click", function () { openWidget(); });
  }

  /* ================= Team ================= */
  function viewTeam(main) {
    main.innerHTML =
      "<h2>Team</h2><p class=\"page-sub\">Agents who take over when the AI hands off. Toggle availability or invite a teammate (demo).</p>" +
      '<div class="card">' + state.team.map(function (t) {
        return '<div class="switch-row"><div><strong>' + esc(t.name) + "</strong> " +
          '<span class="badge badge-grey">' + esc(t.role) + "</span> " +
          '<span class="badge ' + (t.status === "online" ? "badge-green" : "badge-amber") + '">' + esc(t.status) + "</span>" +
          '<div class="demo-note">' + state.conversations.filter(function (c) { return c.assignee === t.id && c.status !== "resolved"; }).length +
          ' open conversation(s)</div></div>' +
          '<button class="btn btn-ghost btn-small" data-toggle-status="' + t.id + '">Set ' +
          (t.status === "online" ? "away" : "online") + "</button></div>";
      }).join("") + "</div>" +
      '<div class="card" style="margin-top:1rem"><h3>Invite teammate</h3>' +
      '<form id="inviteForm"><div class="grid2">' +
      '<div class="field"><label>Name</label><input type="text" id="invName" required placeholder="Alex Smith"></div>' +
      '<div class="field"><label>Role</label><select id="invRole"><option>Agent</option><option>Admin</option></select></div>' +
      '</div><button class="btn btn-primary" type="submit">Send invite (demo)</button></form>' +
      '<p class="demo-note">Demo invite: the teammate is added here instantly. Production sends an email invite.</p></div>';
    main.querySelectorAll("[data-toggle-status]").forEach(function (b) {
      b.addEventListener("click", function () {
        var t = state.team.filter(function (x) { return x.id === b.getAttribute("data-toggle-status"); })[0];
        t.status = t.status === "online" ? "away" : "online"; save(); viewTeam(main);
      });
    });
    $("#inviteForm").addEventListener("submit", function (e) {
      e.preventDefault();
      state.team.push({ id: uid("t"), name: $("#invName").value.trim(),
        role: $("#invRole").value, status: "away" });
      save(); toast("Teammate added (demo). They now appear in the assignee list.");
      viewTeam(main);
    });
  }

  /* ================= Plans ================= */
  function viewPlans(main) {
    var p = plan(), used = usage(), pct = Math.min(100, Math.round(100 * used / p.limit));
    main.innerHTML =
      "<h2>Plans &amp; Billing</h2><p class=\"page-sub\">Simulated billing — no real payment is taken in this demo.</p>" +
      '<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Current plan: ' +
      esc(p.name) + " — $" + p.price + '/month</h3><span class="badge badge-teal">' + pct + "% used</span></div>" +
      '<p class="demo-note">' + used.toLocaleString() + " of " + p.limit.toLocaleString() +
      " AI conversations this month (includes " + state.conversations.length + " live demo conversations).</p>" +
      '<div class="meter"><div style="width:' + pct + '%"></div></div></div>' +
      '<div class="cards3">' + RD.PLANS.map(function (pl) {
        var current = pl.id === state.plan;
        return '<article class="card price-card' + (current ? " popular" : "") + '">' +
          (current ? '<span class="badge badge-green">Current plan</span>' : "") +
          "<h3>" + esc(pl.name) + '</h3><p class="price">$' + pl.price + "<small>/month</small></p><ul>" +
          pl.features.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" +
          (current ? '<button class="btn btn-ghost" disabled>Current plan</button>'
            : '<button class="btn btn-primary" data-upgrade="' + pl.id + '">' +
              (pl.price > p.price ? "Upgrade" : "Switch") + " to " + esc(pl.name) + " (simulated)</button>") +
          "</article>";
      }).join("") + "</div>" +
      '<div class="card" style="margin-top:1rem"><h3>Invoice history (simulated)</h3>' +
      "<table><tr><th>Invoice</th><th>Date</th><th>Plan</th><th>Amount</th><th>Status</th></tr>" +
      [1, 2, 3].map(function (i) {
        var d = new Date(Date.now() - i * 30 * 24 * 3600 * 1000);
        return "<tr><td>INV-00" + (4 - i) + "</td><td>" + d.toLocaleDateString() + "</td><td>" +
          esc(p.name) + "</td><td>$" + p.price + '.00</td><td><span class="badge badge-green">Paid (simulated)</span></td></tr>';
      }).join("") + "</table></div>";
    main.querySelectorAll("[data-upgrade]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.plan = b.getAttribute("data-upgrade"); save();
        toast("Simulated upgrade complete — you are on " + plan().name + ". No payment was taken.");
        viewPlans(main);
      });
    });
  }

  /* ================= AI settings ================= */
  function viewSettings(main) {
    var s = state.settings;
    main.innerHTML =
      "<h2>AI Settings</h2><p class=\"page-sub\">Control how the AI talks, when it hands off, and what it must never answer. " +
      "Every change affects the live widget and Test the AI immediately.</p>" +
      '<div class="grid2"><div class="card"><h3>Personality</h3>' +
      '<div class="field"><label>Business name</label><input type="text" id="setBiz" value="' + esc(s.businessName) + '"></div>' +
      '<div class="field"><label>Tone</label><select id="setTone">' +
      ["friendly", "professional", "concise"].map(function (t) {
        return '<option value="' + t + '"' + (s.tone === t ? " selected" : "") + ">" +
          t.charAt(0).toUpperCase() + t.slice(1) + "</option>";
      }).join("") + "</select></div>" +
      '<div class="field"><label>Greeting message</label><input type="text" id="setGreeting" value="' + esc(s.greeting) + '"></div>' +
      '<div class="field"><label>Fallback message <span class="hint">(when it doesn\'t know)</span></label>' +
      '<input type="text" id="setFallback" value="' + esc(s.fallback) + '"></div>' +
      '<div class="field"><label>Business hours</label><input type="text" id="setHours" value="' + esc(s.businessHours) + '">' +
      '<span class="hint">Outside hours the AI still answers and captures tickets for the morning.</span></div>' +
      '<button class="btn btn-primary" id="setSave">Save personality</button></div>' +

      '<div class="card"><h3>Guardrails &amp; handoff</h3>' +
      '<div class="field"><label>Confidence threshold: <span id="thrVal">' + s.confidenceThreshold + "%</span></label>" +
      '<input type="range" id="setThreshold" min="10" max="95" value="' + s.confidenceThreshold + '">' +
      '<span class="hint">Below this confidence the AI stops guessing and offers a human. ' +
      "Raise it and more questions hand off; lower it and the AI answers more. Try it in Test the AI.</span></div>" +
      switchRow("onlyKb", "Only answer from knowledge base", s.onlyFromKb) +
      switchRow("grRefunds", "Never answer refunds — always a human", s.guardrails.refunds) +
      switchRow("grLegal", "Never answer legal topics", s.guardrails.legal) +
      switchRow("grMedical", "Never answer medical topics", s.guardrails.medical) +
      '<div class="field" style="margin-top:.8rem"><label>Blocked words <span class="hint">(comma separated — triggers handoff)</span></label>' +
      '<input type="text" id="setBlocked" value="' + esc(s.blockedWords.join(", ")) + '" placeholder="e.g. competitor-name, lawsuit"></div>' +
      '<button class="btn btn-primary" id="guardSave">Save guardrails</button></div></div>' +

      '<div class="card" style="margin-top:1rem"><h3>Workspace data</h3>' +
      '<div class="row"><button class="btn btn-ghost" id="exportCsv">Export conversations CSV</button>' +
      '<button class="btn btn-danger" id="resetBtn2">Reset demo data</button></div>' +
      '<p class="demo-note">Demo data lives only in this browser (localStorage). Reset restores the fictional Northwind Outfitters seed.</p></div>';

    $("#setThreshold").addEventListener("input", function (e) {
      $("#thrVal").textContent = e.target.value + "%";
    });
    $("#setSave").addEventListener("click", function () {
      s.businessName = $("#setBiz").value.trim() || s.businessName;
      s.tone = $("#setTone").value;
      s.greeting = $("#setGreeting").value.trim() || s.greeting;
      s.fallback = $("#setFallback").value.trim() || s.fallback;
      s.businessHours = $("#setHours").value.trim() || s.businessHours;
      save(); applyWidgetStyle();
      toast("Personality saved — open the chat widget to hear the new greeting.");
    });
    $("#guardSave").addEventListener("click", function () {
      s.confidenceThreshold = parseInt($("#setThreshold").value, 10);
      s.onlyFromKb = $("#onlyKb").checked;
      s.guardrails.refunds = $("#grRefunds").checked;
      s.guardrails.legal = $("#grLegal").checked;
      s.guardrails.medical = $("#grMedical").checked;
      s.blockedWords = $("#setBlocked").value.split(",").map(function (w) { return w.trim(); }).filter(Boolean);
      save();
      toast("Guardrails saved. Threshold " + s.confidenceThreshold + "% — test it in Test the AI.");
    });
    $("#exportCsv").addEventListener("click", exportCsv);
    $("#resetBtn2").addEventListener("click", resetDemo);
  }
  function switchRow(id, label, checked) {
    return '<div class="switch-row"><span>' + esc(label) + '</span>' +
      '<label class="switch"><input type="checkbox" id="' + id + '"' + (checked ? " checked" : "") +
      "><span></span></label></div>";
  }

  function exportCsv() {
    var rows = [["ticket", "customer", "email", "status", "handled_by", "assignee", "priority", "csat", "created", "first_message"]];
    state.conversations.forEach(function (c) {
      var first = c.messages.filter(function (m) { return m.from === "customer"; })[0];
      rows.push([c.ticket ? c.ticket.number : "", c.customer, c.email || "", c.status, c.handledBy,
        teamName(c.assignee), c.priority, c.csat || "", new Date(c.createdAt).toISOString(),
        first ? first.text : ""]);
    });
    var csv = rows.map(function (r) {
      return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(",");
    }).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "replydesk-conversations.csv";
    document.body.appendChild(a); a.click(); a.remove();
    toast("CSV exported (" + state.conversations.length + " conversations).");
  }

  function resetDemo() {
    state = RD.seedState();
    selectedConvId = null; inboxFilter = "all"; widgetGreeted = false;
    save(); applyWidgetStyle();
    $("#widgetBody").innerHTML = "";
    toast("Demo reset to the original Northwind Outfitters data.");
    if (role !== "customer") renderApp();
    renderSuggested();
  }


  /* ================= Landing hero chat (same engine/state) ================= */
  function heroBubble(m) {
    var body = $("#heroChatBody");
    if (!body) return;
    var div = document.createElement("div");
    div.innerHTML = bubbleHtml(m, true);
    body.appendChild(div.firstChild);
    body.scrollTop = body.scrollHeight;
  }
  function renderHeroChat() {
    var body = $("#heroChatBody");
    if (!body) return;
    body.innerHTML = "";
    heroBubble({ from: "ai", at: Date.now(),
      text: state.settings.widgetGreeting + " " + state.settings.greeting +
        " Try a suggested question, or ask your own." });
    var c = activeConv();
    if (c) c.messages.forEach(heroBubble);
    $("#heroChips").innerHTML = RD.SUGGESTED.map(function (q) {
      return '<button type="button" data-hero-suggest="' + esc(q) + '">' + esc(q) + "</button>";
    }).join("");
    document.querySelectorAll("[data-hero-suggest]").forEach(function (b) {
      b.addEventListener("click", function () { sendHeroMessage(b.getAttribute("data-hero-suggest")); });
    });
  }
  function sendHeroMessage(text) {
    text = String(text || "").trim();
    if (!text) return;
    var c = ensureConv();
    var customerMsg = { from: "customer", text: text, at: Date.now() };
    c.messages.push(customerMsg);
    c.sentiment = RD.sentimentOf(text);
    save();
    heroBubble(customerMsg);
    $("#heroChatText").value = "";
    var body = $("#heroChatBody");
    var typing = document.createElement("div");
    typing.className = "typing"; typing.innerHTML = "<i></i><i></i><i></i>";
    body.appendChild(typing); body.scrollTop = body.scrollHeight;
    setTimeout(function () {
      typing.remove();
      var d = RD.decide(text, state);
      if (d.type === "answer") {
        var m = { from: "ai", text: tonePrefix() + d.answer, at: Date.now(),
          sources: d.sources, confidence: d.confidence, lowConfidence: !!d.lowConfidence };
        c.messages.push(m); save(); heroBubble(m);
      } else {
        if (d.type === "fallback") recordUnanswered(text);
        c.status = "needs-human"; c.handledBy = "human";
        if (d.reason === "angry" || String(d.reason).indexOf("guardrail") === 0) c.priority = "high";
        if (!c.ticket) {
          state.counters.ticketSeq++;
          c.ticket = { number: "RD-" + state.counters.ticketSeq, status: "open" };
        }
        c.summary = "Handed to a human (" + String(d.reason).replace(/-/g, " ") +
          "). Customer said: “" + text.slice(0, 140) + "”";
        var hm = { from: "ai", at: Date.now(), handoff: d.reason,
          text: (d.type === "fallback"
            ? "I don't have that in my knowledge yet, so I don't want to guess. I've passed your question to a human agent and added it to the Unanswered queue so it can be taught."
            : d.reason === "angry"
              ? "I'm really sorry — that is not the experience we want for you. I'm bringing in a human agent right now."
              : String(d.reason).indexOf("guardrail") === 0
                ? "I understand — that topic is handled by a human on our team so nothing goes wrong. I've passed this conversation to an agent."
                : "Of course — I've passed this conversation to a human agent with the full transcript.") +
            " Your ticket number is " + c.ticket.number +
            ". Switch to Agent or Admin above to see it in the inbox." };
        c.messages.push(hm); save(); heroBubble(hm);
      }
      renderSuggested();
      if (role !== "customer") renderApp();
    }, 650);
  }

  /* ================= Init ================= */
  document.querySelectorAll(".role-btn").forEach(function (b) {
    b.addEventListener("click", function () { setRole(b.getAttribute("data-role")); });
  });
  $("#brandHome").addEventListener("click", function (e) { e.preventDefault(); setRole("customer"); });
  function focusHeroChat() {
    setRole("customer");
    document.querySelector(".hero-demo").scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(function () { $("#heroChatText").focus(); }, 450);
  }
  $("#heroTryChat").addEventListener("click", focusHeroChat);
  $("#navTryDemo").addEventListener("click", focusHeroChat);
  $("#ctaTryDemo").addEventListener("click", focusHeroChat);
  $("#loginBtn").addEventListener("click", function () { page = "dashboard"; setRole("admin"); });
  $("#footerBrand").addEventListener("click", function (e) { e.preventDefault(); setRole("customer"); window.scrollTo({ top: 0, behavior: "smooth" }); });
  $("#footerAdmin").addEventListener("click", function () { page = "dashboard"; setRole("admin"); });
  $("#footerAgent").addEventListener("click", function () { page = "inbox"; setRole("agent"); });
  $("#heroChatForm").addEventListener("submit", function (e) {
    e.preventDefault(); sendHeroMessage($("#heroChatText").value);
  });
  $("#landingCrawlForm").addEventListener("submit", function (e) {
    e.preventDefault();
    crawlWebsite($("#landingCrawlUrl").value.trim(), {
      btn: $("#landingCrawlBtn"), box: $("#landingCrawlResult"),
      onPaste: function () { page = "knowledge"; setRole("admin"); toast("Paste the website text in Add a document, then index it."); }
    });
  });
  $("#navToggle").addEventListener("click", function () {
    var nav = $("#topNav"), open = nav.classList.toggle("open");
    this.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.querySelectorAll("#topNav a").forEach(function (a) {
    a.addEventListener("click", function () { $("#topNav").classList.remove("open"); });
  });
  window.addEventListener("scroll", function () {
    $("#topbar").classList.toggle("scrolled", window.scrollY > 8);
  }, { passive: true });
  if ("IntersectionObserver" in window) {
    var revealObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); revealObs.unobserve(en.target); }
      });
    }, { threshold: 0.08 });
    document.querySelectorAll(".reveal").forEach(function (el) { revealObs.observe(el); });
  } else {
    document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); });
  }
  $("#copySnippetBtn").addEventListener("click", function () {
    var text = $("#installSnippet").textContent.trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("Install snippet copied."); },
        function () { toast("Copy failed — select the snippet text manually."); });
    } else toast("Select the snippet text and copy it manually.");
  });
  $("#widgetBubble").addEventListener("click", function () { widgetOpen ? closeWidget() : openWidget(); });
  $("#widgetClose").addEventListener("click", closeWidget);
  $("#widgetForm").addEventListener("submit", function (e) {
    e.preventDefault();
    sendCustomerMessage($("#widgetText").value);
  });
  $("#resetDemoBtn").addEventListener("click", resetDemo);

  $("#landingView").hidden = false;
  $("#appView").hidden = true;
  closeWidget();
  renderLanding();
  renderHeroChat();
  applyWidgetStyle();
  renderSuggested();
  save();
})();
