import { act, waitFor } from "@testing-library/react";
import { toast } from "sonner";

/**
 * Dismisses every toast and waits until sonner has taken each one out, for a test's `afterEach`.
 * Sonner takes a dismissed toast out a frame and then a 200 ms timer later; a timer still pending
 * as the file ends runs once the environment has taken the window away, and React, setting the
 * toaster's state, reads the window and throws: an unhandled error that fails the whole run
 * (UI-342). A toast dismissed in the test itself is waited for too.
 */
export async function dismissToasts() {
  act(() => {
    toast.dismiss();
  });
  await waitFor(() => {
    if (document.querySelector("[data-sonner-toast]") !== null)
      throw new Error("a toast is still on its way out");
  });
  // The last of them was taken out by a timer, outside `act`: React's work for it is still
  // queued, and would run with no window too.
  await act(async () => {});
}
