import { useEffect, useState } from "react";
export async function invoke(name, input = {}, options) {
  await window.openldr.ready;
  const response = await window.openldr.invoke(name, input, options);
  if (response?.error)
    throw Error(
      typeof response.error === "string"
        ? response.error
        : response.error.message,
    );
  return response;
}
export function useQuery(name, input, refresh = 0) {
  const key = JSON.stringify(input);
  const [answer, setAnswer] = useState(null);
  useEffect(() => {
    if (!name) return;
    let live = true;
    const timer = setTimeout(
      () =>
        invoke(name, JSON.parse(key))
          .then((data) => {
            if (live) setAnswer({ data, key, name, refresh });
          })
          .catch((error) => {
            if (live) setAnswer({ error: error.message, key, name, refresh });
          }),
      100,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [name, key, refresh]);
  return answer?.key === key &&
    answer?.name === name &&
    answer?.refresh === refresh
    ? answer
    : {};
}
export const stages = {
  ordered: "Awaiting arrival",
  returned: "Returned to site",
  referred: "Dispatched",
  referral_testing: "At reference lab",
  referral_returned: "Report returned",
  rejected_final: "Final rejection",
  rejected: "Redraw needed",
  cancelled: "Cancelled",
  publishing: "Delivery pending",
  released: "Issued",
  received: "Ready to start",
  running: "In progress",
  held: "On hold",
  handoff: "Needs review",
  completed: "Reviewed",
};
export const verbs = {
  return_order: "Returned to site",
  correct: "Correction received",
  dispatch: "Dispatched",
  acknowledge: "Reference lab received specimen",
  record_return: "Reference report returned",
  transcribe: "Transcription started",
  recall: "Referral recalled",
  link_patient: "Patient linked",
  reject_final: "Rejection finalised",
  self_review: "Self-authorised",
  auto_release: "Automatic release approved",
  delivery_failed: "Delivery failed",
  reject: "Specimen rejected",
  cancel: "Cancelled",
  redraw: "Replacement received",
  amend: "Amendment opened",
  publishing: "Delivery started",
  release: "Report issued",
  save_draft: "Draft saved",
  order: "Ordered",
  receive: "Received",
  arrive: "Received",
  claim: "Claimed",
  handoff: "Submitted for review",
  hold: "Placed on hold",
  return: "Returned for correction",
  accept: "Reviewed",
};
export const titleOf = (test) => test.lab?.localDisplay || test.display;
export const dateOf = (value) =>
  new Intl.DateTimeFormat(window.openldr.locale || "en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
