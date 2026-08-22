import { mainnetClient, roundTime, timelockDecrypt } from "tlock-js";

/**
 * Reads one sealed journal entry out of the link that carries it.
 *
 * The ciphertext lives in the URL fragment, which browsers never send to
 * a server: the page is fetched as a static file and the sealed plan is
 * decrypted here, in the reader's own browser, against drand's published
 * signature. Nothing about the entry reaches whoever serves this page.
 *
 * Written to survive being frozen. If this is ever published at an
 * address derived from its own hash, a fix means a new address and dead
 * links — so nothing here leans on a detail that could shift underneath
 * it, and anything unexpected is shown rather than swallowed.
 */

/**
 * Field names are shown as they are sealed, only with underscores opened
 * up and the first letter raised: `stop_loss` reads as `Stop loss`.
 *
 * There is deliberately no table of prettier wordings. A table is a
 * second place where the packet's vocabulary lives, and this page is
 * frozen at an address the packet will outlive — the two would drift,
 * and a renamed field would show under its old name, which in a proof is
 * worse than showing nothing. Names that need translating to be readable
 * should be fixed where they are written, not here.
 */

function humanize(key: string): string {
  const words = key.replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const $ = (id: string) => document.getElementById(id)!;

function show(state: "wait" | "early" | "open" | "error") {
  for (const s of ["wait", "early", "open", "error"]) {
    $(s).hidden = s !== state;
  }
}

function fail(message: string, detail?: string) {
  $("error-msg").textContent = message;
  $("error-detail").textContent = detail ?? "";
  show("error");
}

/** URL-safe base64 back to the armored age text. */
function decodeFragment(raw: string): string {
  const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
  return atob(b64 + pad);
}

/**
 * The round this ciphertext is locked to, read from age's own header —
 * which is plaintext by design:
 *
 *     age-encryption.org/v1
 *     -> tlock 31514212 52db9ba70e0c…
 *
 * Taking it from here rather than from a decryption failure's wording is
 * the difference between "opens at 17:00" and "something went wrong" the
 * day a library rephrases its errors.
 */
function lockedRound(armored: string): number | null {
  const body = armored
    .split("\n")
    .filter((l) => l && !l.startsWith("-----"))
    .join("");
  let header: string;
  try {
    header = atob(body).slice(0, 200);
  } catch {
    return null;
  }
  const m = /->\s*tlock\s+(\d+)/.exec(header);
  return m ? Number(m[1]) : null;
}

const FMT = new Intl.DateTimeFormat([], {
  dateStyle: "full",
  timeStyle: "short",
});

function renderPacket(plaintext: string) {
  let packet: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(plaintext);
    if (parsed && typeof parsed === "object") {
      packet = parsed as Record<string, unknown>;
    }
  } catch {
    // Not this journal's packet — someone's own tlock ciphertext opens
    // here just as well, and showing it plainly beats calling a
    // successful decryption a failure.
  }

  const list = $("packet");
  list.textContent = "";

  const addRow = (label: string, value: unknown) => {
    const row = document.createElement("div");
    row.className = "row";
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    // textContent, never innerHTML: the payload comes from whatever
    // fragment was pasted into the address bar.
    dd.textContent = String(value);
    row.append(dt, dd);
    list.append(row);
  };

  if (packet) {
    // Everything the packet carries, in the order it carries it — an
    // empty value is shown as a dash rather than dropped, because "no
    // stop was set" is itself part of what was sealed.
    const walk = (obj: Record<string, unknown>, depth: number) => {
      for (const [key, value] of Object.entries(obj)) {
        const label = humanize(key);
        if (value && typeof value === "object" && !Array.isArray(value)) {
          const head = document.createElement("div");
          head.className = "section";
          head.textContent = label;
          list.append(head);
          walk(value as Record<string, unknown>, depth + 1);
          continue;
        }
        addRow(
          label,
          value === null || value === undefined || value === ""
            ? "—"
            : Array.isArray(value)
              ? value.join(", ")
              : String(value),
        );
      }
    };
    walk(packet, 0);
  }
  $("raw").textContent = packet ? JSON.stringify(packet, null, 2) : plaintext;
  // With no recognised fields there is nothing above the fold worth
  // collapsing — open the raw view so the page isn't blank.
  ($("raw-details") as HTMLDetailsElement).open = !list.hasChildNodes();
  show("open");
}

async function main() {
  const raw = location.hash.slice(1).trim();
  if (!raw) {
    fail(
      "This address carries no sealed entry.",
      "Open a link as it was published — the encrypted entry is its tail, after the #.",
    );
    return;
  }

  let armored: string;
  try {
    armored = decodeFragment(raw);
  } catch {
    fail(
      "The tail of this address is damaged.",
      "The link was probably cut short when copied — check that you have all of it.",
    );
    return;
  }

  // A half-copied link is the likeliest way this page is ever reached in
  // error, and the library's own words for it ("Armor cannot be decoded
  // if it does not end with a footer!") explain nothing to whoever just
  // clicked.
  if (!armored.includes("-----END AGE ENCRYPTED FILE-----")) {
    fail(
      "This link is incomplete.",
      "The encrypted entry stops halfway — copy the address again, in full.",
    );
    return;
  }

  const client = mainnetClient();

  let info;
  try {
    info = await client.chain().info();
  } catch (e) {
    fail(
      "Can't reach the drand network.",
      `Without its signature the seal cannot be opened. Try again shortly. (${
        e instanceof Error ? e.message : String(e)
      })`,
    );
    return;
  }

  // Ask before knocking: the header says which round unlocks this, so a
  // sealed entry is answered with its opening time instead of an error.
  const round = lockedRound(armored);
  if (round != null) {
    const at = roundTime(info, round);
    if (at > Date.now()) {
      $("early-when").textContent = FMT.format(new Date(at));
      $("early-round").textContent = String(round);
      show("early");
      return;
    }
  }

  try {
    const plaintext = await timelockDecrypt(armored, client);
    renderPacket(plaintext.toString("utf8"));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // The round is signed but the beacon hasn't propagated yet, or this
    // simply isn't a tlock ciphertext.
    const m = /round (\d+)/.exec(message);
    if (m) {
      const at = roundTime(info, Number(m[1]));
      $("early-when").textContent = FMT.format(new Date(at));
      $("early-round").textContent = m[1]!;
      show("early");
      return;
    }
    fail("Couldn\u2019t read this seal.", message);
  }
}

show("wait");
void main();

// Opening a second link from the channel changes only the fragment, and
// a browser treats that as staying on the same page. Without this the
// reader would keep showing the entry from the previous click.
window.addEventListener("hashchange", () => {
  show("wait");
  void main();
});
