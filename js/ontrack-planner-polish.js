/* GCSE ONTRACK — planner responsiveness, clarity and mobile layout.
 * Additive layer: keeps the coordinated planner and gcoStudyPlanner_v1 model.
 */
(function (root) {
  "use strict";

  const MODEL_KEY = "gcoStudyPlanner_v1";
  const $ = (selector, host = document) => host.querySelector(selector);
  const $$ = (selector, host = document) => [...host.querySelectorAll(selector)];

  function createDebouncedAction(action, delayMs = 240, timers = globalThis) {
    let timerId = null;
    const cancel = () => {
      if (timerId === null) return false;
      timers.clearTimeout(timerId);
      timerId = null;
      return true;
    };
    return Object.freeze({
      schedule() {
        cancel();
        timerId = timers.setTimeout(() => {
          timerId = null;
          action();
        }, delayMs);
      },
      flush() {
        if (!cancel()) return false;
        action();
        return true;
      },
      cancel
    });
  }

  function topicSearchMatches(label, query) {
    const normalise = value => String(value || "").toLocaleLowerCase().normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    const needle = normalise(query);
    if (!needle) return true;
    const haystack = normalise(label);
    return needle.split(" ").filter(Boolean).every(part => haystack.includes(part));
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = Object.freeze({ createDebouncedAction, topicSearchMatches });
  }
  if (!root || !root.document) return;

  const doc = root.document;

  function loadStyles() {
    if (doc.querySelector('link[data-gco-planner-polish-css="true"]')) return;
    const link = doc.createElement("link");
    link.rel = "stylesheet";
    link.href = "css/ontrack-planner-polish.css";
    link.dataset.gcoPlannerPolishCss = "true";
    doc.head.appendChild(link);
  }

  function safeReadModel() {
    try {
      const value = JSON.parse(root.localStorage.getItem(MODEL_KEY) || "null");
      return value && typeof value === "object" && !Array.isArray(value) && Array.isArray(value.sessions)
        ? value : null;
    } catch (_) { return null; }
  }

  function readField(card, name) {
    return card.querySelector(`[data-field="${name}"]`)?.value || "";
  }

  function readSlotDraft(host) {
    return $$(".gco-slot-row", host || doc).map(row => ({
      date: $("[data-slot-field=\"date\"]", row)?.value || "",
      start: $("[data-slot-field=\"start\"]", row)?.value || "",
      duration: Number($("[data-slot-field=\"duration\"]", row)?.value || 25)
    }));
  }

  function persistPlannerDraft() {
    const model = safeReadModel();
    const settingsHost = $("#gcoCourseSettings");
    const subjectHost = $("#gcoSubjectChoices");
    if (!model || !settingsHost || !subjectHost) return false;
    const selected = $$("input[type=checkbox]:checked", subjectHost).map(input => input.value);
    const existingPrefs = model.plannerV2Draft?.coursePrefs || model.plannerV2?.coursePrefs || {};
    const coursePrefs = { ...existingPrefs };

    $$(".gco-course-card", settingsHost).forEach(card => {
      const name = card.dataset.subject;
      if (!name) return;
      const read = field => readField(card, field);
      const historyOptions = {};
      ["period", "widerWorld", "thematic", "britishDepth"].forEach(key => {
        historyOptions[key] = read(`history-${key}`);
      });
      const literatureTexts = {
        shakespeare: read("lit-shakespeare"), novel: read("lit-novel"),
        modern: read("lit-modern"), poetry: read("lit-poetry")
      };
      coursePrefs[name] = {
        board: read("board"), tier: read("tier"),
        combinedScienceVariant: read("combinedScienceVariant"),
        historyOptions, historicYear: read("historicYear"), historicSite: read("historicSite"),
        literatureTexts, itQualification: read("itQualification"),
        topics: read("topics").split(/[;\n]+/).map(value => value.replace(/[\r\n]+/g, " ").trim()).filter(Boolean),
        examDate: read("examDate"),
        topicMode: $("[data-field=\"topicMode\"]:checked", card)?.value || "whole",
        purpose: $("[data-field=\"planMode\"]:checked", card)?.value || "weekly",
        slots: readSlotDraft($(".gco-subject-slots", card))
      };
    });

    const nextDraft = {
      subjects: selected, purpose: "per-subject", topicMode: "per-subject", slots: [],
      replaceFutureGenerated: true, weeklyRotation: false, coursePrefs
    };
    const nextPlanner = { ...(model.plannerV2 || {}), coursePrefs };
    if (JSON.stringify(model.plannerV2Draft || null) === JSON.stringify(nextDraft) &&
        JSON.stringify(model.plannerV2 || {}) === JSON.stringify(nextPlanner)) return true;

    model.plannerV2Draft = nextDraft;
    model.plannerV2 = nextPlanner;
    model.updatedAt = new Date().toISOString();
    try {
      root.localStorage.setItem(MODEL_KEY, JSON.stringify(model));
      return true;
    } catch (error) {
      console.warn("GCSE ONTRACK could not save the planner draft.", error);
      return false;
    }
  }

  function setTopicValidation(area, force = false) {
    const card = area.closest(".gco-course-card");
    const feedback = area.parentElement?.querySelector(".gco-topic-validation");
    const api = root.GCOCoordinatedRelease;
    if (!card || !api || typeof api.parseSpecificTopicEntries !== "function") return;
    const mode = $("[data-field=\"topicMode\"]:checked", card)?.value || "whole";
    if (mode !== "specific") {
      area.setAttribute("aria-invalid", "false");
      if (feedback) { feedback.hidden = true; feedback.textContent = ""; }
      return;
    }
    if (!force && area.dataset.topicTouched !== "true") return;
    try {
      api.parseSpecificTopicEntries(area.value, card.dataset.subject || "Subject");
      area.setAttribute("aria-invalid", "false");
      if (feedback) { feedback.hidden = true; feedback.textContent = ""; feedback.classList.remove("is-error"); }
    } catch (error) {
      area.setAttribute("aria-invalid", "true");
      if (feedback) { feedback.hidden = false; feedback.textContent = error.message || "Check the topic wording."; feedback.classList.add("is-error"); }
    }
  }

  function describeChoiceOptions(card) {
    if (card.dataset.gcoOptionSyncInstalled !== "true") {
      card.dataset.gcoOptionSyncInstalled = "true";
      card.addEventListener("change", event => {
        if (!event.target?.matches?.('input[type="radio"][data-field]')) return;
        $$(".gco-subject-config-section", card).forEach(section => {
          $$(".gco-subject-mode-option", section).forEach(label => {
            const input = $("input[type=\"radio\"]", label);
            label.classList.toggle("is-selected", Boolean(input?.checked));
          });
        });
      });
    }
    $$(".gco-subject-config-section", card).forEach(section => {
      const field = $("input[data-field]", section)?.dataset.field;
      const descriptions = field === "topicMode" ? {
        whole: "Work through the mapped checkpoints for this qualification. This is a structured route, not a claim that every specification sub-point is covered.",
        specific: "Choose individual topics from the verified list. ONTRACK schedules only the topics you select."
      } : field === "planMode" ? {
        weekly: "Build steady course coverage using the dates and times you add.",
        exam: "Add the exam date. ONTRACK prioritises this subject before that date."
      } : null;
      if (descriptions) {
        $$(".gco-subject-mode-option", section).forEach(label => {
          const input = $("input", label);
          const copy = $("span", label);
          if (copy && !$("small[data-gco-option-description]", copy)) {
            copy.classList.add("gco-subject-mode-copy");
            const detail = doc.createElement("small");
            detail.dataset.gcoOptionDescription = "true";
            detail.textContent = descriptions[input?.value] || "";
            if (detail.textContent) copy.appendChild(detail);
          }
          label.classList.toggle("is-selected", Boolean(input?.checked));
        });
      }
      section.classList.add("gco-polished-choice-section");
    });

    const tier = $("[data-field=\"tier\"]", card);
    if (tier && !$(".gco-polish-tier-help", card)) {
      const note = doc.createElement("p");
      note.className = "gco-polish-tier-help";
      note.textContent = "Choose the tier shown on your school's exam entry. ONTRACK will not guess; check with your teacher if you are unsure.";
      tier.closest(".gco-field")?.insertAdjacentElement("afterend", note);
    }
    const variant = $("[data-field=\"combinedScienceVariant\"]", card);
    if (variant && !$(".gco-polish-variant-help", card)) {
      const note = doc.createElement("p");
      note.className = "gco-polish-variant-help";
      note.textContent = "Trilogy (8464) and Synergy (8465) are different AQA qualifications. Select the code used by your school.";
      variant.closest(".gco-field")?.insertAdjacentElement("afterend", note);
    }
    const schedule = $(".gco-subject-schedule", card);
    if (schedule && !$(".gco-polish-schedule-help", schedule)) {
      const note = doc.createElement("p");
      note.className = "gco-polish-schedule-help";
      note.textContent = "Each row is a time window for this subject. Add more dates to spread its topics across your week; overlapping sessions are rejected.";
      schedule.appendChild(note);
    }
  }

  function enhancePlannerForm(form) {
    if (form.dataset.gcoPlannerPolishInstalled === "true") return;
    const settingsHost = $("#gcoCourseSettings", form);
    const subjectHost = $("#gcoSubjectChoices", form);
    if (!settingsHost || !subjectHost) return;
    form.dataset.gcoPlannerPolishInstalled = "true";

    const guide = doc.createElement("div");
    guide.className = "gco-planner-howto";
    guide.setAttribute("aria-label", "How to build your study schedule");
    const title = doc.createElement("strong"); title.textContent = "How to build your schedule";
    const steps = doc.createElement("ol");
    ["Select your subjects.", "Open each subject tab and check its course settings.", "Choose whole course or specific topics, then set study dates.", "Generate a preview. Your timetable changes only when you save it."]
      .forEach(value => { const item = doc.createElement("li"); item.textContent = value; steps.appendChild(item); });
    guide.append(title, steps);
    const firstStep = $(".gco-planner-step", form);
    if (firstStep) firstStep.insertAdjacentElement("beforebegin", guide);

    const syncSubjectTiles = () => {
      $$(".gco-subject-choice", subjectHost).forEach(label => {
        label.classList.toggle("is-selected", Boolean($("input[type=\"checkbox\"]:checked", label)));
      });
    };
    subjectHost.addEventListener("change", syncSubjectTiles);
    syncSubjectTiles();

    const enhanceCards = () => {
      $$(".gco-course-card", settingsHost).forEach(describeChoiceOptions);
    };
    enhanceCards();
    if (root.MutationObserver) {
      const cardObserver = new root.MutationObserver(records => {
        if (records.some(record => [...record.addedNodes].some(node =>
          node.nodeType === 1 && (node.matches?.(".gco-course-card") || node.querySelector?.(".gco-course-card"))))) enhanceCards();
      });
      cardObserver.observe(settingsHost, { childList: true });
    }

    function filterRenderedTopics(search) {
      const picker = search.closest(".gco-topic-picker");
      const list = $(".gco-topic-check-list", picker);
      if (!list) return;
      const choices = $$(".gco-topic-check", list);
      let visible = 0;
      choices.forEach(choice => {
        const show = topicSearchMatches(choice.textContent, search.value);
        choice.hidden = !show;
        if (show) visible += 1;
      });
      let empty = $(".gco-topic-no-results", list);
      if (!empty) {
        empty = doc.createElement("p"); empty.className = "gco-topic-no-results";
        empty.textContent = "No topics match that search."; list.appendChild(empty);
      }
      empty.hidden = visible > 0;
    }

    settingsHost.addEventListener("input", event => {
      const target = event.target;
      if (target?.matches?.(".gco-topic-search")) return;
      if (!target?.matches?.("[data-field], [data-slot-field], .gco-topic-check input")) return;
      event.stopPropagation();
      if (target.matches('[data-field="topics"]')) {
        target.dataset.topicTouched = "true";
        setTopicValidation(target, false);
      }
      draftPersistence.schedule();
    }, true);

    settingsHost.addEventListener("change", event => {
      const target = event.target;
      if (!target?.matches?.('[data-field="topics"]')) return;
      event.stopPropagation();
      target.dataset.topicTouched = "true";
      setTopicValidation(target, true);
      draftPersistence.flush();
    }, true);

    settingsHost.addEventListener("focusout", event => {
      const target = event.target;
      if (!target?.matches?.('[data-field="topics"]')) return;
      target.dataset.topicTouched = "true";
      setTopicValidation(target, true);
      draftPersistence.flush();
    });

    settingsHost.addEventListener("click", event => {
      const tab = event.target?.closest?.("[data-subject-tab]");
      if (!tab) return;
      root.requestAnimationFrame(() => {
        const active = $(".gco-subject-tab-panel:not([hidden])", settingsHost);
        if (active) active.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    });

    $$(".gco-topic-search-label input", settingsHost).forEach(search => {
      if (search.dataset.gcoFastFilter === "true") return;
      search.dataset.gcoFastFilter = "true";
      const filterTimer = createDebouncedAction(() => filterRenderedTopics(search), 70, root);
      search.addEventListener("input", event => {
        event.stopImmediatePropagation();
        filterTimer.schedule();
      }, true);
      search.addEventListener("change", () => filterTimer.flush());
      filterRenderedTopics(search);
    });

    const message = $("#gcoPlannerMessage", form);
    if (message && !$(".gco-planner-save-safety-note", form)) {
      const note = doc.createElement("p"); note.className = "gco-planner-save-safety-note";
      note.textContent = "Preview is read-only. Saving replaces only future ONTRACK-generated sessions for the selected subjects. Manual, completed, missed, historical and resource-linked sessions are kept.";
      message.insertAdjacentElement("beforebegin", note);
    }

    form.addEventListener("submit", () => draftPersistence.flush(), true);
    doc.addEventListener("visibilitychange", () => {
      if (doc.visibilityState === "hidden") draftPersistence.flush();
    });
    root.addEventListener("pagehide", () => draftPersistence.flush());
  }

  const draftPersistence = createDebouncedAction(() => {
    if (!persistPlannerDraft()) {
      const note = $("#gcoPlannerMessage");
      if (note) { note.textContent = "Your topic changes are still on screen, but the browser could not save the draft. Check available device storage before leaving this page."; note.classList.add("is-error"); }
    }
  }, 450, root);

  function refineDrawerCopy(drawer) {
    const note = $(".gco-drawer-recommended-resources > p", drawer);
    if (note && /No verified recommendation is mapped for this exact subject and topic yet/i.test(note.textContent || "")) {
      note.textContent = "No checked exact-topic recommendation is available yet. Any resources already saved to this session appear in Linked resources below.";
    }
  }

  function installWhenReady() {
    const page = (root.location.pathname.split("/").pop() || "index.html").toLowerCase();
    if (page === "plan.html") {
      const currentForm = $("#gcoCoordinatedForm");
      if (currentForm) { enhancePlannerForm(currentForm); return; }
      if (!root.MutationObserver) return;
      const observer = new root.MutationObserver(() => {
        const form = $("#gcoCoordinatedForm");
        if (!form) return;
        observer.disconnect();
        enhancePlannerForm(form);
      });
      observer.observe(doc.body, { childList: true, subtree: true });
      root.setTimeout(() => observer.disconnect(), 10000);
    }
    if (page === "timetable.html") {
      const panel = $("#gcoCalendarPanel");
      if (panel) panel.setAttribute("aria-label", "Study calendar");
      const updateDrawer = () => {
        const drawer = $("#gcoSessionDrawer");
        if (!drawer || drawer.hidden) return;
        drawer.setAttribute("aria-label", "Selected study session details and controls");
        refineDrawerCopy(drawer);
      };
      doc.addEventListener("click", event => {
        const control = event.target?.closest?.(".gco-calendar-open, .gco-calendar-move-grip, .gco-calendar-resize-grip");
        if (control) root.setTimeout(updateDrawer, 0);
      });
      if (root.MutationObserver && panel) {
        const wrapper = panel.closest(".gco-calendar-panel-wrap") || panel.parentElement;
        if (wrapper) {
          const observer = new root.MutationObserver(() => {
            updateDrawer();
            const drawer = $("#gcoSessionDrawer");
            if (drawer && !drawer.hidden) observer.disconnect();
          });
          observer.observe(wrapper, { childList: true });
          root.setTimeout(() => observer.disconnect(), 15000);
        }
      }
    }
  }

  loadStyles();
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", installWhenReady, { once: true });
  else installWhenReady();
})(typeof window !== "undefined" ? window : null);
