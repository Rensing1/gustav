import { simulateKeyboard } from "./support/keyboard";
import { newBrowserContext } from "./support/browser-context";
import { expect, test, type Browser, type BrowserContext, type Page } from "./support/feature-test";

import { currentUserSub, login } from "./support/auth";
import { prepareCompletedDialogTurn } from "./support/dialog-session-fixture";
import { e2eEmail, e2ePassword, webBase } from "./support/e2e-env";
import { ensureLearnerUser, ensureTeacherUser } from "./support/keycloak";
import { seedLearnerDialogCourse } from "./support/seed-data";

const password = e2ePassword;

function visibleAboveKeyboard(el: Element) {
  const viewport = window.visualViewport!;
  const box = el.getBoundingClientRect();
  const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
  return box.top >= viewport.offsetTop && box.bottom <= viewport.offsetTop + viewport.height
    && el.contains(hit);
}

async function authenticatedPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await newBrowserContext(browser, { baseURL: webBase });
  return { context, page: await context.newPage() };
}

test("@feature-acceptance keeps question and answer above the iPad keyboard", async ({ browser }) => {
  const teacherEmail = e2eEmail("teacher");
  const learnerEmail = e2eEmail("learner");
  await ensureTeacherUser(teacherEmail, password);
  await ensureLearnerUser(learnerEmail, password);

  const teacher = await authenticatedPage(browser);
  const learner = await authenticatedPage(browser);
  try {
    await login(teacher.page, teacherEmail, password);
    await login(learner.page, learnerEmail, password);
    const learnerSub = await currentUserSub(learner.page);
    const seeded = await seedLearnerDialogCourse(teacher.page, learner.page, "Dialog Lernraum Referenz");

    await learner.page.setViewportSize({ width: 1600, height: 1000 });
    await learner.page.goto(`/learning/courses/${seeded.courseId}/units/${seeded.unitId}`);
    await expect(learner.page.getByRole("navigation", { name: "Kontextnavigation" })).toBeVisible();
    await learner.page.getByRole("button", { name: /beginnen/i }).first().click();
    await expect(learner.page.getByRole("region", { name: "KI-Dialog" })).toBeVisible();
    await expect(learner.page.getByText("Welche Beobachtung möchtest du zuerst untersuchen?")).toBeVisible();
    await expect(learner.page.getByText("Fasse deine wichtigste Erkenntnis zusammen.")).toBeHidden();
    await expect(learner.page.getByRole("button", { name: "Zur Abschlussaufgabe" })).toBeHidden();
    await prepareCompletedDialogTurn({ courseId: seeded.courseId, taskId: seeded.taskId, learnerSub, longTranscript: true, multilineQuestion: true });
    await learner.page.reload();
    const answer = learner.page.getByRole("textbox", { name: /Deine Antwort/ });
    for (const [width, height] of [[1194, 834], [834, 1194]]) {
      await learner.page.setViewportSize({ width, height });
      await answer.fill("Erste Zeile\nZweite Zeile\nDritte Zeile");
      await simulateKeyboard(learner.page, 360);
      await expect.poll(() => answer.evaluate(field => {
        const viewport = window.visualViewport!;
        const box = field.getBoundingClientRect();
        const style = getComputedStyle(field);
        const transcript = document.querySelector(".dialog-transcript")!.getBoundingClientRect();
        const question = document.querySelector(".dialog-message--current .dialog-message__bubble")!.getBoundingClientRect();
        return question.top >= Math.max(viewport.offsetTop, transcript.top) - 1 && question.bottom <= transcript.bottom + 1
          && box.bottom <= viewport.offsetTop + viewport.height
          && box.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 2 >= 3 * parseFloat(style.lineHeight) - 1
          && transcript.bottom <= box.top && transcript.height >= 80;
      })).toBe(true);
    }
    const log = learner.page.getByRole("log");
    await log.evaluate(el => { el.scrollTop = 0; });
    await answer.press("End");
    await answer.press("a");
    expect(await log.evaluate(el => el.scrollTop)).toBe(0);
    const previousHeight = await log.evaluate(el => el.clientHeight);
    await simulateKeyboard(learner.page, 400);
    await expect.poll(() => log.evaluate(el => el.clientHeight)).toBeGreaterThan(previousHeight);
    await log.evaluate(() => new Promise(requestAnimationFrame));
    expect(await log.evaluate(el => el.scrollTop)).toBe(0);

    const draft = await answer.inputValue();
    // Exercise the send button without sending learner text to an external AI provider.
    const turns = "**/dialog-sessions/*/turns";
    await learner.page.route(turns, route => route.fulfill({
      status: 503, json: { detail: "Testunterbrechung" }
    }));
    const sent = learner.page.waitForRequest(request => request.url().endsWith("/turns") && request.method() === "POST");
    await learner.page.getByRole("button", { name: "Antwort senden" }).click();
    expect((await sent).postDataJSON().student_message_md).toContain("Dritte Zeile");
    const failure = learner.page.getByText("Testunterbrechung");
    await expect(failure).toBeVisible();
    await answer.focus();
    await expect(answer).toHaveValue(draft);
    await expect.soft.poll(() => failure.evaluate(visibleAboveKeyboard)).toBe(true);

    const steps = learner.page.getByRole("list", { name: "Ablauf der Aufgabe" });
    const layoutHeight = await learner.page.evaluate(() => window.innerHeight);
    const zoom = { offsetTop: 0, offsetLeft: 120, scale: 2 };
    await simulateKeyboard(learner.page, layoutHeight / 2, zoom);
    await expect.soft(steps).toBeVisible();
    await simulateKeyboard(learner.page, layoutHeight / 2 - 160, zoom);
    await expect(steps).toBeHidden();
    await expect.soft.poll(() => answer.evaluate(field => {
      const box = field.getBoundingClientRect();
      const viewport = window.visualViewport!;
      return box.left >= viewport.offsetLeft - 1 && box.right <= viewport.offsetLeft + viewport.width + 1;
    }), { message: "Both reply field edges fit the panned, zoomed viewport" }).toBe(true);
    await learner.page.unroute(turns);
    await learner.page.reload();
    await learner.page.getByRole("button", { name: "Zur Abschlussaufgabe" }).click();
    const closingAnswer = learner.page.getByLabel("Deine Antwort", { exact: true });
    await closingAnswer.fill("Meine Erkenntnis");
    await simulateKeyboard(learner.page, 360);
    await learner.page.setViewportSize({ width: 1194, height: 834 });
    // A panned iPad viewport can end at the layout bottom despite the open keyboard.
    await simulateKeyboard(learner.page, 360, { offsetTop: 474 });
    await expect.poll(() => closingAnswer.evaluate(field => {
      const viewport = window.visualViewport!;
      const prompt = document.getElementById("dialog-closing-prompt")!.getBoundingClientRect();
      return prompt.top >= viewport.offsetTop - 1
        && field.getBoundingClientRect().bottom <= viewport.offsetTop + viewport.height + 1;
    })).toBe(true);
    await expect(closingAnswer).toHaveValue("Meine Erkenntnis");
    const submit = learner.page.getByRole("button", { name: "Gespräch und Antwort abgeben" });
    await learner.page.route("**/dialog-sessions/*/complete", route => route.fulfill({
      status: 503, json: { detail: "Abgabe vorübergehend unterbrochen" }
    }), { times: 1 });
    await submit.click();
    const closingFailure = learner.page.getByText("Abgabe vorübergehend unterbrochen");
    await expect(closingFailure).toBeVisible();
    await closingAnswer.focus();
    await expect(closingAnswer).toHaveValue("Meine Erkenntnis");
    await expect.soft.poll(() => closingFailure.evaluate(visibleAboveKeyboard), {
      message: "The closing error stays visible while editing the draft"
    }).toBe(true);
    await simulateKeyboard(learner.page, 834, { offsetTop: 0 });
    await submit.click();
    await expect(learner.page.getByRole("region", { name: "Deine Bearbeitung", exact: true })).toBeVisible();
  } finally {
    await learner.context.close();
    await teacher.context.close();
  }
});
