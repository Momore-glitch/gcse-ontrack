/* GCSE ONTRACK — make Cancel exit session edit mode without closing the drawer. */
(function () {
  "use strict";

  if (document.documentElement.dataset.gcoDrawerCancelFix === "true") return;
  document.documentElement.dataset.gcoDrawerCancelFix = "true";

  document.addEventListener("click", event => {
    const cancel = event.target?.closest?.(
      "#gcoSessionDrawer .gco-session-drawer-form .gco-drawer-actions button"
    );
    if (!cancel || cancel.type !== "button" || (cancel.textContent || "").trim().toLowerCase() !== "cancel") return;

    const form = cancel.closest(".gco-session-drawer-form");
    const drawer = cancel.closest("#gcoSessionDrawer");
    if (!form || !drawer) return;

    // Prevent the original handler from rebuilding the same edit form.
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "btn secondary gco-session-drawer-edit";
    const isMissed = (drawer.querySelector(".gco-session-drawer-header .gco-kicker")?.textContent || "")
      .trim().toLowerCase() === "missed session";
    editButton.textContent = isMissed ? "Edit / reschedule session" : "Edit session";
    editButton.setAttribute("aria-label", editButton.textContent);
    editButton.addEventListener("click", () => {
      const selectedSessionButton = document.querySelector(
        "#gcoCalendarPanel .gco-calendar-event.is-selected .gco-calendar-open"
      );
      if (selectedSessionButton) {
        selectedSessionButton.click();
        return;
      }
      const message = document.createElement("p");
      message.className = "gco-drawer-message is-error";
      message.setAttribute("role", "status");
      message.textContent = "Select this session on the calendar to reopen its edit controls.";
      editButton.insertAdjacentElement("afterend", message);
    });

    // Keep the session details, timer and resources visible; replace only the edit form.
    form.replaceWith(editButton);
  }, true);
})();
