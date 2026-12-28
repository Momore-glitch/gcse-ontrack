/* GCSE ONTRACK — prevent generic links being attached as lesson-specific.
 * Existing mismatched links can be unticked and removed; new links require an
 * exact topic tag as well as the correct subject (or a deliberate General tag).
 */
(() => {
  "use strict";

  let activeResourceId = "";
  let observer = null;
  let queued = false;

  const normalise = value => String(value || "").trim().toLowerCase().replace(/\s+/g, " ");

  function resourceTopicTags(resource) {
    return [...new Set([resource?.topic, resource?.tag]
      .flatMap(value => String(value || "").split(";"))
      .map(normalise)
      .filter(Boolean))];
  }

  function exactTopicMatch(resource, subject, topic) {
    const wantedTopic = normalise(topic);
    const wantedSubject = normalise(subject);
    if (!resource || !wantedTopic || !wantedSubject) return false;
    const tags = resourceTopicTags(resource);
    if (!tags.includes(wantedTopic)) return false;

    const primary = normalise(resource.subject);
    const related = Array.isArray(resource.relatedSubjects) ? resource.relatedSubjects.map(normalise) : [];
    return primary === wantedSubject || primary === "general" || related.includes(wantedSubject);
  }

  function readResources() {
    try {
      const raw = localStorage.getItem("resources");
      const value = raw !== null
        ? JSON.parse(raw)
        : typeof window.getCollection === "function" ? window.getCollection("resources") : [];
      return Array.isArray(value) ? value : null;
    } catch (_) { return null; }
  }

  function resourceForDialog(dialog) {
    const id = String(dialog?.dataset.gcoResourceId || "");
    if (!id) return null;
    const rows = readResources();
    return rows ? rows.find(item => item && String(item.id) === id) || null : null;
  }

  function sessionLabel(label) {
    const heading = label?.querySelector(".rc-session-choice-info strong")?.textContent || "";
    const parts = heading.split(" · ");
    if (parts.length < 2) return null;
    return { subject: parts.shift().trim(), topic: parts.join(" · ").trim() };
  }

  function applyDialog(dialog) {
    if (!dialog || !dialog.isConnected || !dialog.querySelector(".rc-session-choice-list")) return;
    const save = dialog.querySelector(".rc-dialog-footer .rc-button-primary");
    if (!save || !/^save session links$/i.test(save.textContent.trim())) return;

    const resource = resourceForDialog(dialog);
    const labels = [...dialog.querySelectorAll(".rc-session-choice")];
    const summary = dialog.querySelector(".rc-dialog-message");
    if (!resource) {
      if (summary && summary.dataset.gcoMessage !== "unavailable") {
        summary.textContent = "ONTRACK could not verify this resource, so session links cannot be changed safely.";
        summary.classList.add("is-error");
        summary.dataset.gcoMessage = "unavailable";
      }
      save.disabled = true;
      return;
    }

    let mismatchCount = 0;
    let selectedMismatchCount = 0;
    labels.forEach(label => {
      const checkbox = label.querySelector('input[type="checkbox"]');
      const details = label.querySelector(".rc-session-choice-info small");
      const session = sessionLabel(label);
      if (!checkbox || !session || !details) return;
      const match = exactTopicMatch(resource, session.subject, session.topic);
      label.classList.toggle("is-topic-match", match);
      label.classList.toggle("is-topic-mismatch", !match);
      checkbox.dataset.gcoExactTopicMatch = match ? "true" : "false";

      if (details.dataset.gcoOriginalText === undefined) details.dataset.gcoOriginalText = details.textContent;
      const base = details.dataset.gcoOriginalText;
      let detailText = "";
      if (match) {
        checkbox.disabled = false;
        detailText = `${base} · Exact topic match`;
      } else {
        mismatchCount += 1;
        checkbox.disabled = !checkbox.checked;
        if (checkbox.checked) selectedMismatchCount += 1;
        detailText = checkbox.checked
          ? `${base} · Existing link has a topic mismatch — untick to remove`
          : `${base} · Not eligible: exact topic match required`;
      }
      // Avoid a MutationObserver feedback loop: unchanged text is never rewritten.
      if (details.textContent !== detailText) details.textContent = detailText;
    });

    if (summary) {
      const message = selectedMismatchCount
        ? `${selectedMismatchCount} existing link${selectedMismatchCount === 1 ? "" : "s"} do not match this topic. Untick them to remove; no new mismatched links can be saved.`
        : mismatchCount
          ? "Only exact subject and topic matches can be linked. Other sessions are disabled."
          : "Every eligible session shown is an exact topic match.";
      if (summary.textContent !== message || summary.dataset.gcoMessage !== "ready") {
        summary.textContent = message;
        summary.classList.toggle("is-error", selectedMismatchCount > 0);
        summary.dataset.gcoMessage = "ready";
      }
    }
    save.disabled = selectedMismatchCount > 0;
  }

  function scheduleApply() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(() => {
      queued = false;
      const dialog = document.querySelector("#rcDialogHost .rc-dialog");
      if (dialog && activeResourceId && !dialog.dataset.gcoResourceId) dialog.dataset.gcoResourceId = activeResourceId;
      applyDialog(dialog);
    });
  }

  function handleClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const opener = target.closest(".rc-resource-card .rc-resource-actions button");
    if (opener && /^(?:link to session|manage sessions)$/i.test(opener.textContent.trim())) {
      activeResourceId = String(opener.closest(".rc-resource-card")?.dataset.resourceId || "");
      return;
    }

    const save = target.closest("#rcDialogHost .rc-dialog .rc-dialog-footer .rc-button-primary");
    if (!save || !/^save session links$/i.test(save.textContent.trim())) return;
    const dialog = save.closest(".rc-dialog");
    if (!dialog) return;
    applyDialog(dialog);
    const mismatches = [...dialog.querySelectorAll('.rc-session-choice input[type="checkbox"]')]
      .filter(input => input.checked && input.dataset.gcoExactTopicMatch !== "true");
    if (mismatches.length || save.disabled) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      const first = mismatches[0];
      if (first) first.focus();
    }
  }

  function install() {
    const host = document.getElementById("rcDialogHost");
    if (!host || host.dataset.gcoResourceAttachmentGuard === "true") return;
    document.addEventListener("click", handleClick, true);
    document.addEventListener("input", event => {
      if (event.target?.matches?.("#rcDialogHost .rc-dialog input[type='search']")) scheduleApply();
    }, true);
    document.addEventListener("change", event => {
      if (event.target?.matches?.("#rcDialogHost .rc-dialog .rc-session-choice input[type='checkbox']")) scheduleApply();
    }, true);
    observer = new MutationObserver(scheduleApply);
    observer.observe(host, { childList: true, subtree: true });
    host.dataset.gcoResourceAttachmentGuard = "true";
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
  else install();

  if (window.__GCO_RESOURCE_ATTACHMENT_GUARD_TEST_MODE__ === true) {
    window.GCOResourceAttachmentGuardTest = Object.freeze({ normalise, resourceTopicTags, exactTopicMatch, sessionLabel });
  }
})();
