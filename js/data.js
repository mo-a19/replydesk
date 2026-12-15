/* ReplyDesk — seed data + demo AI retrieval engine.
   Demo AI = keyword retrieval over the knowledge base (no external AI model).
   Works in the browser (window.RD) and in Node (module.exports) for testing. */
(function (global) {
  "use strict";

  var STOP = {};
  ("a an the is are was were do does did how what when where who why can i you your yours we our " +
   "to of in on for and or if it its this that with from at be been am me my please tell about " +
   "have has had will would should there their they them then than so as by not no yes get got " +
   "want need know much many long take takes").split(" ").forEach(function (w) { STOP[w] = true; });

  function tokenize(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/)
      .filter(function (w) { return w.length > 1 && !STOP[w]; })
      .map(stem);
  }
  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 4 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 3 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }

  /* Split a document into retrievable chunks (paragraphs, long ones by sentence). */
  function chunkText(text) {
    var paras = String(text || "").split(/\n{2,}|\r\n{2,}/).map(function (p) { return p.trim(); })
      .filter(function (p) { return p.length > 0; });
    if (!paras.length && String(text || "").trim()) paras = [String(text).trim()];
    var chunks = [];
    paras.forEach(function (p) {
      if (p.length <= 420) { chunks.push(p); return; }
      var sentences = p.match(/[^.!?]+[.!?]+/g) || [p];
      var cur = "";
      sentences.forEach(function (s) {
        if ((cur + s).length > 420 && cur) { chunks.push(cur.trim()); cur = s; }
        else cur += s;
      });
      if (cur.trim()) chunks.push(cur.trim());
    });
    return chunks;
  }

  function buildIndex(docs) {
    var chunks = [];
    (docs || []).forEach(function (doc) {
      if (doc.status && doc.status !== "indexed") return;
      chunkText(doc.body).forEach(function (text, i) {
        chunks.push({
          docId: doc.id, docTitle: doc.title, url: doc.url || null,
          text: text, terms: tokenize(doc.title + " " + text),
          titleTerms: tokenize(doc.title), n: i
        });
      });
    });
    return chunks;
  }

  /* Score every chunk against the question. Returns sorted matches. */
  function search(question, docs) {
    var qTerms = tokenize(question);
    var unique = [];
    qTerms.forEach(function (t) { if (unique.indexOf(t) === -1) unique.push(t); });
    if (!unique.length) return { qTerms: unique, matches: [] };
    var chunks = buildIndex(docs);
    var df = {};
    chunks.forEach(function (c) {
      var seen = {};
      c.terms.forEach(function (t) { if (!seen[t]) { seen[t] = true; df[t] = (df[t] || 0) + 1; } });
    });
    var total = Math.max(chunks.length, 1);
    var matches = chunks.map(function (c) {
      var score = 0, matched = 0;
      unique.forEach(function (t) {
        var inBody = c.terms.indexOf(t) !== -1;
        var inTitle = c.titleTerms.indexOf(t) !== -1;
        if (inBody || inTitle) {
          matched++;
          var idf = Math.log(1 + total / (1 + (df[t] || 0)));
          score += idf * (inTitle ? 1.8 : 1);
        }
      });
      var coverage = matched / unique.length;
      return { chunk: c, score: score, matched: matched, coverage: coverage };
    }).filter(function (m) { return m.matched > 0; })
      .sort(function (a, b) { return b.score - a.score; });
    return { qTerms: unique, matches: matches };
  }

  function confidenceFrom(match, qTermCount) {
    if (!match || !match.matched) return 8;
    var conf = 30 + 62 * match.coverage;
    if (match.matched >= 3) conf += 6;
    if (qTermCount === 1 && match.matched === 1) conf = Math.max(conf, 70);
    return Math.min(97, Math.round(conf));
  }

  var HUMAN_PHRASES = ["talk to human", "talk to a human", "speak to human", "speak to a human",
    "real person", "human agent", "talk to someone", "speak to someone", "customer service rep",
    "live agent", "human please", "agent please", "talk to an agent", "speak to an agent"];
  var ANGRY_WORDS = ["angry", "furious", "terrible", "awful", "worst", "useless", "ridiculous",
    "unacceptable", "disgusting", "hate", "scam", "fraud", "never again", "fed up", "outrageous"];
  var TOPIC_WORDS = {
    refunds: ["refund", "money back", "chargeback", "reimburse"],
    legal: ["legal", "lawyer", "sue", "lawsuit", "court", "attorney"],
    medical: ["medical", "doctor", "diagnosis", "prescription", "symptom"]
  };

  function containsAny(text, phrases) {
    var t = " " + String(text || "").toLowerCase() + " ";
    return phrases.some(function (p) { return t.indexOf(p) !== -1; });
  }

  /* Main decision function. Pure: same inputs -> same output. Used by the
     widget, the playground and the Node test harness. */
  function decide(question, state) {
    var settings = state.settings;
    var q = String(question || "").trim();
    var lower = q.toLowerCase();

    // 1) Customer explicitly asks for a human.
    if (containsAny(lower, HUMAN_PHRASES)) {
      return { type: "handoff", reason: "human-request", confidence: 0,
        answer: null, sources: [] };
    }
    // 2) Guardrail topics the AI must never answer.
    var guardrails = settings.guardrails || {};
    for (var topic in TOPIC_WORDS) {
      if (guardrails[topic] && containsAny(lower, TOPIC_WORDS[topic])) {
        return { type: "handoff", reason: "guardrail-" + topic, confidence: 0,
          answer: null, sources: [] };
      }
    }
    // 3) Blocked words.
    var blocked = (settings.blockedWords || []).filter(function (w) { return w.trim(); });
    if (blocked.length && containsAny(lower, blocked.map(function (w) { return w.toLowerCase(); }))) {
      return { type: "handoff", reason: "blocked-word", confidence: 0, answer: null, sources: [] };
    }
    // 4) Angry sentiment -> human, with empathy handled by the caller.
    if (containsAny(lower, ANGRY_WORDS)) {
      return { type: "handoff", reason: "angry", confidence: 0, answer: null, sources: [] };
    }

    // 5) Taught Q&A pairs override document answers.
    var qTerms = tokenize(q);
    var bestQa = null, bestQaScore = 0;
    (state.qas || []).forEach(function (qa) {
      var qaTerms = tokenize(qa.question);
      if (!qaTerms.length || !qTerms.length) return;
      var hit = qaTerms.filter(function (t) { return qTerms.indexOf(t) !== -1; }).length;
      var score = hit / Math.max(qaTerms.length, qTerms.length);
      if (score > bestQaScore) { bestQaScore = score; bestQa = qa; }
    });
    if (bestQa && bestQaScore >= 0.55) {
      return { type: "answer", reason: "qa-match", confidence: 95,
        answer: bestQa.answer,
        sources: [{ title: "Q&A: " + bestQa.question, url: null }] };
    }

    // 6) Retrieval over knowledge documents.
    var result = search(q, state.docs);
    var top = result.matches[0] || null;
    var confidence = confidenceFrom(top, result.qTerms.length);
    var threshold = settings.confidenceThreshold;

    if (!top || confidence < threshold) {
      // Admin turned "only answer from knowledge base" off: answer with the
      // closest match but flag it clearly as low confidence.
      if (settings.onlyFromKb === false && top && confidence >= 25) {
        return { type: "answer", reason: "low-confidence-allowed", confidence: confidence,
          lowConfidence: true, answer: top.chunk.text,
          sources: [{ title: top.chunk.docTitle, url: top.chunk.url }] };
      }
      return { type: "fallback", reason: "low-confidence", confidence: confidence,
        answer: null,
        sources: top ? [{ title: top.chunk.docTitle, url: top.chunk.url }] : [] };
    }

    var sources = [];
    result.matches.slice(0, 3).forEach(function (m) {
      var key = m.chunk.docTitle + "|" + (m.chunk.url || "");
      if (!sources.some(function (s) { return (s.title + "|" + (s.url || "")) === key; })) {
        sources.push({ title: m.chunk.docTitle, url: m.chunk.url });
      }
    });
    return { type: "answer", reason: "retrieval", confidence: confidence,
      answer: top.chunk.text, sources: sources.slice(0, 2) };
  }

  function sentimentOf(text) {
    if (containsAny(text, ANGRY_WORDS)) return "angry";
    if (containsAny(text, ["thanks", "thank you", "great", "perfect", "awesome", "love"])) return "happy";
    return "neutral";
  }

  /* ---------------- Seed data (fictional demo business) ---------------- */
  var now = Date.now();
  var H = 3600 * 1000, D = 24 * H;

  function seedState() {
    return {
      version: 1,
      plan: "growth",
      usageBase: 1240,
      settings: {
        businessName: "Northwind Outfitters",
        tone: "friendly",
        greeting: "Hi there! Ask me anything about orders, shipping, returns or sizing.",
        fallback: "I don't have that in my knowledge yet, so I don't want to guess.",
        confidenceThreshold: 55,
        onlyFromKb: true,
        guardrails: { refunds: true, legal: true, medical: true },
        blockedWords: [],
        widgetColor: "#0b6b7a",
        widgetPosition: "right",
        widgetGreeting: "Hi! How can we help?",
        businessHours: "Mon-Sat, 9am-6pm"
      },
      team: [
        { id: "t1", name: "Maya Chen", role: "Admin", status: "online" },
        { id: "t2", name: "Jordan Lee", role: "Agent", status: "online" },
        { id: "t3", name: "Priya Nair", role: "Agent", status: "away" }
      ],
      docs: [
        { id: "d1", title: "Shipping & Delivery", type: "document", status: "indexed", updatedAt: now - 2 * D,
          body: "Standard shipping takes 3 to 5 business days and costs $4.95. Orders over $75 ship free with standard shipping.\n\nExpress shipping takes 1 to 2 business days and costs $12.95. Orders placed before 2pm Eastern ship the same business day.\n\nWe ship to the United States and Canada. International delivery outside North America is not available yet.\n\nEvery order gets a tracking link by email as soon as it leaves our warehouse. Tracking updates can take up to 24 hours to appear." },
        { id: "d2", title: "Returns & Exchanges", type: "document", status: "indexed", updatedAt: now - 3 * D,
          body: "You can return any unused item within 60 days of delivery for a full refund to your original payment method.\n\nTo start a return, open your order confirmation email and tap Start a return. We email you a prepaid return label within one business day.\n\nExchanges for a different size or colour are free. The replacement ships as soon as the carrier scans your return parcel.\n\nFinal sale items marked with a red tag cannot be returned or exchanged." },
        { id: "d3", title: "Refund Policy", type: "document", status: "indexed", updatedAt: now - 5 * D,
          body: "Refunds are issued to the original payment method within 5 to 10 business days after we receive and inspect your return.\n\nIf your item arrives damaged or faulty, contact us within 14 days and we will refund or replace it, including return shipping.\n\nGift card purchases are refunded as store credit." },
        { id: "d4", title: "Size Guide", type: "document", status: "indexed", updatedAt: now - 6 * D,
          body: "Our jackets and fleeces run true to size. If you plan to layer heavily underneath, choose one size up.\n\nBoot sizing: order your usual shoe size. Half sizes should size down for hiking boots and up for trail runners.\n\nEvery product page has exact measurements in inches and centimetres. Between sizes? Our support team can help you pick." },
        { id: "d5", title: "Warranty", type: "document", status: "indexed", updatedAt: now - 8 * D,
          body: "All Northwind gear includes a 2-year warranty covering defects in materials and workmanship.\n\nThe warranty does not cover normal wear, accidental damage, or items altered by a third party.\n\nTo make a warranty claim, keep your order number and a photo of the defect, then contact support. Approved claims are repaired or replaced free of charge." },
        { id: "d6", title: "Opening Hours & Contact", type: "document", status: "indexed", updatedAt: now - 1 * D,
          body: "Our support team is available Monday to Saturday, 9am to 6pm Eastern. The AI assistant answers instantly at any hour.\n\nOur flagship store at 418 Cascade Avenue, Bend, Oregon is open Monday to Saturday 9am to 8pm and Sunday 10am to 5pm.\n\nYou can also email support@northwind.example and we reply within one business day." },
        { id: "d7", title: "Pricing & Discounts", type: "document", status: "indexed", updatedAt: now - 4 * D,
          body: "Students get 15 percent off with a verified student email. The discount applies to full-price items only.\n\nWe price-match identical items sold by authorised retailers within 14 days of purchase.\n\nDiscount codes cannot be combined. The best single discount is applied automatically at checkout." },
        { id: "d8", title: "Orders & Account Help", type: "document", status: "indexed", updatedAt: now - 2 * D,
          body: "To track your order, use the tracking link in your shipping email or sign in and open Order history.\n\nYou can change or cancel an order within 2 hours of placing it from your account page. After that, the order is being packed and cannot be changed.\n\nForgot your password? Tap Forgot password on the sign-in page and we will email you a reset link that works for 1 hour." }
      ],
      qas: [
        { id: "q1", question: "Do you offer gift wrapping?", answer: "Yes — gift wrapping is free on every order. Tick 'This is a gift' at checkout and we will wrap it and hide prices from the packing slip.", createdAt: now - 3 * D },
        { id: "q2", question: "Can I pick up my order in store?", answer: "Yes, free pickup is available at our Bend flagship store. Choose 'Store pickup' at checkout and we will email you when it is ready, usually within 4 hours.", createdAt: now - 2 * D }
      ],
      conversations: seedConversations(),
      unanswered: [
        { id: "u1", question: "Do you sell replacement tent poles?", count: 4, lastAt: now - 5 * H },
        { id: "u2", question: "Can I rent gear for a weekend trip?", count: 3, lastAt: now - 9 * H },
        { id: "u3", question: "Do you ship to Alaska and Hawaii?", count: 2, lastAt: now - 1 * D }
      ],
      savedReplies: [
        { id: "s1", title: "Apology + fix", text: "I'm really sorry about that — let me fix it for you right now." },
        { id: "s2", title: "Tracking help", text: "Your tracking link is in the shipping email we sent. If it hasn't updated in 24 hours, I'll chase the carrier for you." },
        { id: "s3", title: "Closing", text: "Anything else I can help with today? Thanks for shopping with Northwind Outfitters." }
      ],
      history: [
        { day: "Mon", conversations: 42, resolved: 31, handoffs: 8 },
        { day: "Tue", conversations: 55, resolved: 41, handoffs: 10 },
        { day: "Wed", conversations: 48, resolved: 35, handoffs: 9 },
        { day: "Thu", conversations: 63, resolved: 49, handoffs: 11 },
        { day: "Fri", conversations: 71, resolved: 55, handoffs: 13 },
        { day: "Sat", conversations: 66, resolved: 50, handoffs: 12 },
        { day: "Sun", conversations: 39, resolved: 29, handoffs: 7 }
      ],
      counters: { ticketSeq: 1042, convSeq: 100 },
      activeConversationId: null
    };
  }

  function msg(from, text, at, extra) {
    var m = { from: from, text: text, at: at };
    if (extra) for (var k in extra) m[k] = extra[k];
    return m;
  }

  function seedConversations() {
    var list = [
      { id: "c1", customer: "Alex Rivera", email: "alex@example.com", status: "resolved", handledBy: "ai",
        assignee: null, priority: "normal", tags: ["shipping"], csat: 5, createdAt: now - 3 * H, slaDue: now - 2 * H,
        summary: "Asked about standard shipping time. AI answered from Shipping & Delivery.",
        messages: [msg("customer", "How long does standard shipping take?", now - 3 * H),
          msg("ai", "Standard shipping takes 3 to 5 business days and costs $4.95. Orders over $75 ship free with standard shipping.", now - 3 * H + 4000, { sources: [{ title: "Shipping & Delivery" }], confidence: 92 })] },
      { id: "c2", customer: "Sam Whitaker", email: "sam@example.com", status: "needs-human", handledBy: "human",
        assignee: null, priority: "high", tags: ["refund"], csat: null, createdAt: now - 40 * 60000, slaDue: now + 20 * 60000,
        summary: "Refund request for a jacket. Guardrail topic, handed to a human with full transcript.",
        messages: [msg("customer", "I want a refund for my jacket, it arrived with a broken zip.", now - 40 * 60000),
          msg("ai", "I understand — refunds are handled by a human on our team so nothing goes wrong. I've passed this conversation to an agent with everything you've told me.", now - 40 * 60000 + 4000, { handoff: "guardrail-refunds" })] },
      { id: "c3", customer: "Taylor Brooks", email: "taylor@example.com", status: "needs-human", handledBy: "human",
        assignee: "t2", priority: "high", tags: ["angry", "delivery"], csat: null, createdAt: now - 2 * H, slaDue: now - 30 * 60000,
        summary: "Angry about a late delivery. Sentiment trigger handed off to Jordan Lee.",
        messages: [msg("customer", "This is terrible, my order is a week late and nobody replied to my email!", now - 2 * H),
          msg("ai", "I'm really sorry — that is not the experience we want for you. I'm bringing in a human agent right now who can chase this properly.", now - 2 * H + 4000, { handoff: "angry" })] },
      { id: "c4", customer: "Jamie Fox", email: "jamie@example.com", status: "resolved", handledBy: "ai",
        assignee: null, priority: "normal", tags: ["sizing"], csat: 4, createdAt: now - 5 * H, slaDue: now - 4 * H,
        summary: "Boot sizing question answered from the Size Guide.",
        messages: [msg("customer", "I wear a half size, what boot size should I order?", now - 5 * H),
          msg("ai", "Boot sizing: order your usual shoe size. Half sizes should size down for hiking boots and up for trail runners.", now - 5 * H + 4000, { sources: [{ title: "Size Guide" }], confidence: 88 })] },
      { id: "c5", customer: "Robin Chen", email: "robin@example.com", status: "open", handledBy: "human",
        assignee: "t3", priority: "normal", tags: ["warranty"], csat: null, createdAt: now - 6 * H, slaDue: now + 3 * H,
        summary: "Warranty claim for a tent seam. Priya asked for a photo of the defect.",
        messages: [msg("customer", "The seam on my tent split after two trips. Is that covered?", now - 6 * H),
          msg("ai", "All Northwind gear includes a 2-year warranty covering defects in materials and workmanship.", now - 6 * H + 4000, { sources: [{ title: "Warranty" }], confidence: 85 }),
          msg("customer", "Can I talk to a human about the claim?", now - 6 * H + 60000),
          msg("agent", "Of course — Priya here. Could you share a photo of the split seam and your order number? Then I'll start the claim for you.", now - 5 * H, { agentName: "Priya Nair" })] },
      { id: "c6", customer: "Casey Morgan", email: "casey@example.com", status: "resolved", handledBy: "ai",
        assignee: null, priority: "low", tags: ["hours"], csat: 5, createdAt: now - 8 * H, slaDue: now - 7 * H,
        summary: "Asked Sunday store hours. Answered from Opening Hours & Contact.",
        messages: [msg("customer", "What time does the Bend store open on Sunday?", now - 8 * H),
          msg("ai", "Our flagship store at 418 Cascade Avenue, Bend, Oregon is open Monday to Saturday 9am to 8pm and Sunday 10am to 5pm.", now - 8 * H + 4000, { sources: [{ title: "Opening Hours & Contact" }], confidence: 90 })] },
      { id: "c7", customer: "Devon Price", email: "devon@example.com", status: "resolved", handledBy: "human",
        assignee: "t2", priority: "normal", tags: ["exchange"], csat: 5, createdAt: now - 1 * D, slaDue: now - 20 * H,
        summary: "Size exchange arranged by Jordan Lee.",
        messages: [msg("customer", "Can I exchange my fleece for a bigger size?", now - 1 * D),
          msg("ai", "Exchanges for a different size or colour are free. The replacement ships as soon as the carrier scans your return parcel.", now - 1 * D + 4000, { sources: [{ title: "Returns & Exchanges" }], confidence: 91 }),
          msg("agent", "Jordan here — I've emailed your free exchange label. Anything else?", now - 23 * H, { agentName: "Jordan Lee" })] },
      { id: "c8", customer: "Morgan Hale", email: "morgan@example.com", status: "needs-human", handledBy: "human",
        assignee: null, priority: "normal", tags: ["unknown"], csat: null, createdAt: now - 25 * 60000, slaDue: now + 95 * 60000,
        summary: "Asked about gear rental — not in knowledge base. AI was honest and handed off.",
        messages: [msg("customer", "Can I rent gear for a weekend trip?", now - 25 * 60000),
          msg("ai", "I don't have that in my knowledge yet, so I don't want to guess. I've passed your question to a human agent.", now - 25 * 60000 + 4000, { handoff: "low-confidence", confidence: 12 })] }
    ];
    list.forEach(function (c) {
      c.notes = c.notes || [];
      c.ticket = c.status === "resolved" && c.handledBy === "ai" ? null :
        { number: "RD-" + (1000 + parseInt(c.id.slice(1), 10)), status: c.status === "resolved" ? "resolved" : (c.assignee ? "pending" : "open") };
      c.sentiment = sentimentOf(c.messages.map(function (m) { return m.text; }).join(" "));
    });
    return list;
  }

  /* Clearly labelled sample website pages, used only when the visitor picks
     "Use sample website" — never presented as a real crawl. */
  var SAMPLE_WEBSITE = {
    label: "Sample website (fictional demo pages — not a real crawl)",
    pages: [
      { url: "https://northwind.example/help/loyalty", title: "Trail Points Loyalty",
        text: "Trail Points is our free loyalty programme. You earn 1 point for every dollar you spend, and 100 points equals $5 off your next order.\n\nPoints never expire while your account is active. Members also get early access to seasonal sales and free express shipping during their birthday month." },
      { url: "https://northwind.example/help/repairs", title: "Repairs Service",
        text: "Our in-house repair team fixes zips, seams, buckles and tent poles. Most repairs cost between $15 and $45 and take 7 to 10 business days.\n\nDrop your item at the Bend store or post it to us with the repair form. We confirm the price before starting any work." },
      { url: "https://northwind.example/help/gift-cards", title: "Gift Cards",
        text: "Gift cards are available from $25 to $500 and are delivered by email within minutes. They never expire and can be used online or in store.\n\nGift card balances can be checked on your account page at any time." }
    ]
  };

  var PLANS = [
    { id: "starter", name: "Starter", price: 29, limit: 500,
      features: ["500 AI conversations / month", "Knowledge base + website import", "Chat widget", "Email support"] },
    { id: "growth", name: "Growth", price: 79, limit: 2000,
      features: ["2,000 AI conversations / month", "Human inbox + tickets", "Analytics + unanswered queue", "Guardrails + confidence control"] },
    { id: "scale", name: "Scale", price: 149, limit: 10000,
      features: ["10,000 AI conversations / month", "Teams + assignment rules", "Widget customiser", "Priority support"] }
  ];

  var SUGGESTED = [
    "How long does standard shipping take?",
    "How do I return an item?",
    "What size boots should I order?",
    "What are your opening hours?",
    "Do you offer gift wrapping?",
    "I need a refund"
  ];

  var RD = {
    tokenize: tokenize, chunkText: chunkText, buildIndex: buildIndex,
    search: search, decide: decide, sentimentOf: sentimentOf,
    seedState: seedState, SAMPLE_WEBSITE: SAMPLE_WEBSITE,
    PLANS: PLANS, SUGGESTED: SUGGESTED
  };

  if (typeof module !== "undefined" && module.exports) module.exports = RD;
  global.RD = RD;
})(typeof window !== "undefined" ? window : globalThis);
