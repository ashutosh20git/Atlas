import { expect, test, type Page } from "@playwright/test";

// Phase 6: every PEGE simulator task can be finished, the Expt 4 bench follows guide 8.2,
// and every page fits a 360px phone.
const answer = async (page: Page, wrong: string, right: string) => {
  await page.getByRole("radio", { name: wrong }).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Not this one.")).toBeVisible();
  await page.getByRole("radio", { name: right }).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Task complete.")).toBeVisible();
};
const press = async (page: Page, name: string, times: number) => {
  for (let i = 0; i < times; i++) await page.getByRole("button", { name }).click();
};

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
});
test.afterEach(() => expect(errors).toEqual([]));

test("Expt 1: break-over voltage falls with gate current", async ({ page }) => {
  await page.goto("/labs/pege/scr-vi");
  await expect(page.getByText("illustrative curve, not a datasheet", { exact: false })).toBeVisible();
  await press(page, "Increase Gate current IG (mA)", 2);
  await answer(page, "They are the same current", "To turn on, the internal transistor action");
});

test("Expt 2: VT from three transfer readings", async ({ page }) => {
  await page.goto("/labs/pege/mosfet-vi");
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "Record reading" }).click();
    await page.getByRole("button", { name: "Increase Gate-source voltage VGS (V)" }).click();
  }
  await expect(page.getByRole("definition").filter({ hasText: /^3\.00 V$/ })).toBeVisible();
  await answer(page, "The meter reads", "In saturation ID grows with the square");
});

test("Expt 3: the guide's table value at 60°, then half Vdc at 90°", async ({ page }) => {
  await page.goto("/labs/pege/semi-converter");
  await expect(page.getByText("16.21 V").first()).toBeVisible();
  await expect(page.getByText("21.53 V").first()).toBeVisible();
  await press(page, "Increase Firing angle α (degrees)", 2);
  await expect(page.getByText("10.80 V").first()).toBeVisible();
  await answer(page, "The firing angle is limited", "The freewheeling path");
});

test("Expt 4: inversion with an inductive load", async ({ page }) => {
  await page.goto("/labs/pege/full-converter");
  await press(page, "Increase Firing angle α (degrees)", 4);
  await page.getByRole("radio", { name: "Highly inductive (RL)" }).check();
  await expect(page.getByText("-10.80 V").first()).toBeVisible();
  await answer(page, "The SCRs fire twice", "The inductor keeps the current flowing");
});

test("Expt 4 bench: supply stays off until wired, and readings export", async ({ page }) => {
  await page.goto("/labs/pege/full-converter?tab=practice");
  await page.getByRole("button", { name: "Switch supply on" }).click();
  await expect(page.getByText(/stays off until the wiring is complete/)).toBeVisible();
  const connect = page.getByRole("button", { name: "Connect", exact: true });
  await expect(connect.nth(1)).toBeDisabled();
  for (let i = 0; i < 4; i++) await connect.first().click();
  await page.getByRole("button", { name: "Switch supply on" }).click();
  await page.getByRole("button", { name: "Record reading" }).click();
  await expect(page.getByRole("cell", { name: "10.80" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "16.97" })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download readings (CSV)" }).click();
  expect((await download).suggestedFilename()).toBe("full-converter-readings.csv");
  await page.getByRole("button", { name: "Disconnect" }).nth(2).click();
  await expect(page.getByText("Disconnected. The supply has been switched off.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch supply on" })).toBeVisible();
});

test("Expt 4 bench: 3D view by default, with a 2D drawing to switch to", async ({ page }) => {
  await page.goto("/labs/pege/full-converter?tab=practice");
  const view = page.getByRole("img", { name: /^3D bench\./ });
  await expect(view).toBeVisible();
  await expect(view.locator("canvas")).toBeVisible();
  await expect(view).toHaveAccessibleName(/Connected: 0 of 4\. Supply off\./);
  await page.getByRole("button", { name: "Connect", exact: true }).first().click();
  await expect(view).toHaveAccessibleName(/Connected: 1 of 4/);
  await page.getByRole("button", { name: "Show the 2D drawing" }).click();
  await expect(page.getByRole("img", { name: /^Bench drawing\./ })).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Show the 3D view" }).click();
  await expect(page.getByRole("img", { name: /^3D bench\./ })).toBeVisible();
});

test("Expt 4 bench: without WebGL, the 2D drawing has the same steps", async ({ page }) => {
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype as unknown as { getContext: (type: string, ...rest: unknown[]) => unknown };
    const orig = proto.getContext;
    proto.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type.startsWith("webgl") || type === "experimental-webgl") return null;
      return orig.call(this, type, ...rest);
    };
  });
  await page.goto("/labs/pege/full-converter?tab=practice");
  await expect(page.getByText("This browser cannot show the 3D bench, so it shows the 2D drawing.")).toBeVisible();
  await expect(page.getByRole("img", { name: /^Bench drawing\./ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Show the 3D view" })).toHaveCount(0);
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Connect", exact: true }).first().click();
  await page.getByRole("button", { name: "Switch supply on" }).click();
  await page.getByRole("button", { name: "Record reading" }).click();
  await expect(page.getByRole("cell", { name: "10.80" })).toBeVisible();
});

test("Practice lab: only on experiments with a bench, and the 3D code loads only when the tab opens", async ({ page }) => {
  await page.goto("/labs/itct/huffman");
  await expect(page.getByRole("tab", { name: "Manual" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Practice lab" })).toHaveCount(0);
  await page.goto("/labs/pege/full-converter");
  await expect(page.getByRole("tab", { name: "Manual" })).toHaveAttribute("aria-selected", "true");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("tab", { name: "Practice lab" }).click();
  await expect(page).toHaveURL(/tab=practice/);
  await expect(page.getByRole("img", { name: /^3D bench\./ }).locator("canvas")).toBeVisible();
});

const practice: { slug: string; steps: number; supply: string; cell: string }[] = [
  { slug: "scr-vi", steps: 4, supply: "supply", cell: "0" },
  { slug: "mosfet-vi", steps: 4, supply: "supply", cell: "0.00" },
  { slug: "semi-converter", steps: 4, supply: "supply", cell: "10.80" },
  { slug: "full-converter", steps: 4, supply: "supply", cell: "10.80" },
  { slug: "pwm-inverter", steps: 4, supply: "supply", cell: "0.8" },
  { slug: "dc-chopper", steps: 4, supply: "supply", cell: "12.00" },
  { slug: "ac-regulator", steps: 4, supply: "supply", cell: "16.97" },
  { slug: "pv-array", steps: 5, supply: "lamp", cell: "1000" },
];
for (const x of practice) {
  test(`Practice lab ${x.slug}: wire in order, switch on, record a reading`, async ({ page }) => {
    await page.goto(`/labs/pege/${x.slug}?tab=practice`);
    const view = page.getByRole("img", { name: /^3D bench\./ });
    await expect(view.locator("canvas")).toBeVisible();
    await page.getByRole("button", { name: `Switch ${x.supply} on` }).click();
    await expect(page.getByText(/stays off until the wiring is complete/)).toBeVisible();
    const connect = page.getByRole("button", { name: "Connect", exact: true });
    await expect(connect).toHaveCount(x.steps);
    for (let i = 0; i < x.steps; i++) await connect.first().click();
    await expect(view).toHaveAccessibleName(new RegExp(`Connected: ${x.steps} of ${x.steps}\\.`));
    await page.getByRole("button", { name: `Switch ${x.supply} on` }).click();
    await expect(view).toHaveAccessibleName(new RegExp(`${x.supply} on`, "i"));
    await page.getByRole("button", { name: "Record reading" }).click();
    await expect(page.getByRole("cell", { name: x.cell, exact: true }).first()).toBeVisible();
  });
}

test("Expt 5: over-modulation", async ({ page }) => {
  await page.goto("/labs/pege/pwm-inverter");
  await expect(page.getByText("bipolar switching", { exact: false }).first()).toBeVisible();
  await press(page, "Increase Modulation index m", 7);
  await answer(page, "The DC link voltage drops", "The reference is taller than the carrier");
});

test("Expt 6: quarter duty cycle", async ({ page }) => {
  await page.goto("/labs/pege/dc-chopper");
  await press(page, "Decrease Duty cycle D", 5);
  await expect(page.getByText("6.00 V").first()).toBeVisible();
  await expect(page.getByText("12.00 V").first()).toBeVisible();
  await answer(page, "The meter adds", "RMS squares the voltage");
});

test("Expt 7: average is zero", async ({ page }) => {
  await page.goto("/labs/pege/ac-regulator");
  await expect(page.getByText("21.53 V").first()).toBeVisible();
  await answer(page, "The SCRs block all the current", "Each positive half-cycle is matched");
});

test("Expt 8: irradiance and temperature", async ({ page }) => {
  await page.goto("/labs/pege/pv-array");
  await page.getByRole("button", { name: "Decrease Irradiance G (W/m²)" }).click();
  await page.getByRole("button", { name: "Increase Cell temperature (°C)" }).click();
  await answer(page, "Heat reduces the light", "Heat raises the diode's saturation current");
});

test("no sideways scroll at 360px on any PEGE page", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const slug of ["scr-vi", "mosfet-vi", "semi-converter", "full-converter", "pwm-inverter", "dc-chopper", "ac-regulator", "pv-array"]) {
    await page.goto(`/labs/pege/${slug}`);
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(sw, slug).toBeLessThanOrEqual(cw);
  }
});
