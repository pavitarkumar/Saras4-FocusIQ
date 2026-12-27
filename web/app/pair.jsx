"use client";
import { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { QrCode, Smartphone, Unlink, ChevronDown } from "lucide-react";
function validateQrPayload(payload, rawJson) {
  if (payload.v !== 2 || !Number.isInteger(payload.v))
    return "Invalid QR field 'v': must be integer 2.";
  if (typeof payload.api !== "string" || !payload.api.startsWith("https://"))
    return "Invalid QR field 'api': must use https:// (set NEXT_PUBLIC_API_URL to your public HTTPS backend URL).";
  let parsed;
  try {
    parsed = new URL(payload.api);
  } catch {
    return "Invalid QR field 'api': malformed URL.";
  }
  if (
    parsed.hostname === "localhost" ||
    parsed.hostname === "127.0.0.1" ||
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(parsed.hostname)
  )
    return "Invalid QR field 'api': localhost and private IPs are rejected by FocusIQ Link 2.1.";
  if (parsed.port !== "")
    return "Invalid QR field 'api': explicit port is not allowed.";
  if (parsed.pathname !== "/" || payload.api.endsWith("/"))
    return "Invalid QR field 'api': must not include a path or trailing slash.";
  if (typeof payload.account !== "string" || !/^[0-9a-f]{64}$/.test(payload.account))
    return "Invalid QR field 'account': expected 64 lowercase hex characters.";
  if (typeof payload.ticket !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(payload.ticket))
    return "Invalid QR field 'ticket': expected 43 URL-safe characters.";
  if (typeof payload.ending !== "string" || !/^[0-9]{4}$/.test(payload.ending))
    return "Invalid QR field 'ending': expected a 4-digit string.";
  if (rawJson.length >= 900)
    return "Invalid QR payload: exceeds 900 character limit.";
  return null;
}

export function LinkPhone({ data, api, base, user, ending, offline, refresh }) {
  const [qr, show] = useState(null),
    [expired, setExpired] = useState(false),
    [disconnected, setDisconnected] = useState(false),
    [guide, setGuide] = useState(false),
    [seconds, tick] = useState(0),
    [busy, wait] = useState(false),
    [err, fail] = useState("");
  const [clock, setClock] = useState(Date.now());
  const code = data.ending || qr?.ending || ending || "----";
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!qr) return;
    const left = Math.max(0, qr.expires - Math.floor(clock / 1000));
    tick(left);
    if (qr.previous !== data.linked && data.linked) {
      show(null);
      setExpired(false);
    } else if (left <= 0) {
      show(null);
      setExpired(true);
    }
  }, [clock, qr, data.linked]);
  async function change(remove = false) {
    if (
      remove &&
      !confirm(
        "Stop this phone and invalidate any outstanding QR code? Your recorded history will stay.",
      )
    )
      return;
    wait(true);
    fail("");
    try {
      if (remove) {
        await api("/pair", null, "DELETE");
        show(null);
        setExpired(false);
        setDisconnected(true);
      } else {
        const parsed = new URL(base);
        const origin = parsed.origin;
        const info = await api("/pair", {});
        const accountEnding = String(info.ending || code);
        const payload = {
          v: 2,
          api: origin,
          account: info.account,
          ticket: info.ticket,
          ending: accountEnding,
        };
        const value = JSON.stringify(payload);
        const validationError = validateQrPayload(payload, value);
        if (validationError) throw Error(validationError);
        setExpired(false);
        setDisconnected(false);
        show({
          value,
          expires: info.expires,
          previous: data.linked,
          ending: accountEnding,
        });
      }
      refresh();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const age = data.last
    ? Math.max(0, Math.round((clock - Date.parse(data.last)) / 1000))
    : null;
  const mins = age !== null ? Math.floor(age / 60) : 0;
  const statusHeading = offline
    ? "Connection error"
    : qr
      ? "Waiting for QR scan"
      : expired && !data.linked
        ? "QR expired"
        : !data.linked
          ? disconnected
            ? "Disconnected"
            : "Phone not connected"
          : age === null
            ? "Connected, waiting for first sync"
            : age < 60
              ? "Recently synced"
              : `Last synced ${mins} ${mins === 1 ? "minute" : "minutes"} ago`;
  return (
    <section className="card mb-5">
      <div className="flex flex-wrap items-center gap-4">
        <Smartphone className="icon" />
        <div className="flex-1 min-w-48">
          <h2 className="!mb-0">{statusHeading}</h2>
          <p>
            Account ID •••• {code}
            {data.last
              ? " · Synced " + new Date(data.last).toLocaleString()
              : data.linked
                ? " · Start live sync on your phone."
                : " · Scan once using FocusIQ Link 2.1."}
          </p>
        </div>
        <button disabled={busy} onClick={() => change()}>
          <QrCode size={18} />
          {qr ? "Refresh QR" : data.linked ? "Replace phone" : "Connect phone"}
        </button>
        {(data.linked || qr || data.pending) && (
          <button
            className="quiet"
            disabled={busy}
            onClick={() => change(true)}
          >
            <Unlink size={16} />
            {data.linked ? "Disconnect" : "Cancel link"}
          </button>
        )}
      </div>
      {err && <div className="error">{err}</div>}
      {qr && (
        <div className="mt-5 border-t grid md:grid-cols-[280px_1fr] items-center gap-5 pt-4">
          <QRCodeSVG
            value={qr.value}
            level="M"
            size={264}
            marginSize={4}
            style={{ maxWidth: "100%", height: "auto" }}
          />
          <div className="space-y-3">
            <span className="pill">One use · {seconds}s left</span>
            <h2>Scan with FocusIQ Link 2.1</h2>
            <p>
              Confirm <strong>Account ID •••• {qr.ending}</strong> and the API
              host below on your phone, then tap <strong>Link &amp; share</strong>.
            </p>
            <b className="break-all">{new URL(base).host}</b>
            {new URL(base).hostname === "localhost" && (
              <small className="block text-amber-700">
                Note: A physical Android phone requires a deployed HTTPS{" "}
                <code>NEXT_PUBLIC_API_URL</code> (localhost is rejected by the
                APK).
              </small>
            )}
            <p>
              Keep this code private. A successful scan replaces any previous
              phone. Closing this page does not cancel the code.
            </p>
          </div>
        </div>
      )}
      <div className="mt-4 pt-3 border-t border-[#dee7e5]">
        <button
          type="button"
          className="quiet !px-3 !py-1.5 text-sm"
          onClick={() => setGuide(!guide)}
        >
          <ChevronDown
            size={16}
            className={guide ? "rotate-180 transition-transform" : "transition-transform"}
          />
          {guide ? "Hide" : "Show"} Android 2.1 permission &amp; pairing guide
        </button>
        {guide && (
          <div className="mt-3 space-y-2 text-sm text-[#526565]">
            <ol className="list-decimal pl-5 space-y-1.5">
              <li>Open <strong>FocusIQ Link 2.1</strong> on your Android phone.</li>
              <li>Tap <strong>Open Usage access</strong>.</li>
              <li>Select <strong>FocusIQ Link</strong> from the list.</li>
              <li>
                If the permission switch is greyed out, return to the app and
                tap <strong>Open App info</strong>.
              </li>
              <li>
                If Android offers <strong>Allow restricted settings</strong>,
                confirm it only if you trust the application.
              </li>
              <li>
                Reopen <strong>Usage access</strong> and manually enable the
                permission.
              </li>
              <li>
                Tap <strong>Check today&apos;s usage</strong> to verify local
                usage detection.
              </li>
              <li>
                Open this website dashboard and click{" "}
                <strong>Connect phone</strong> to generate the QR.
              </li>
              <li>Scan the QR using <strong>FocusIQ Link</strong>.</li>
              <li>
                Verify the four-digit account code (
                <strong>Account ID •••• {code}</strong>) and backend hostname.
              </li>
              <li>
                Confirm <strong>Link &amp; share</strong> and start live
                synchronization.
              </li>
            </ol>
            <small className="block">
              Note: The website cannot directly detect Android permission status;
              verify usage detection inside the app before scanning.
            </small>
          </div>
        )}
      </div>
    </section>
  );
}
export function Insights({ data, apply }) {
  const days = Object.keys(data.history).sort().reverse();
  const [active, pick] = useState("");
  const day = days.includes(active) ? active : days[0];
  const latest = data.saved.plans[0];
  const pred = data.saved.predictions[0];
  const [view, setView] = useState(false);
  return (
    <div className="grid md:grid-cols-2 gap-5 mt-5">
      <section className="card">
        <h2>Daily app history</h2>
        {!day ? (
          <p>Your first sync will appear here.</p>
        ) : (
          <>
            <select
              aria-label="History date"
              value={day}
              onChange={(e) => pick(e.target.value)}
              className="border p-2 rounded-lg my-2"
            >
              {days.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <div className="max-h-52 overflow-y-auto">
              {Object.entries(data.history[day])
                .sort((a, b) => b[1] - a[1])
                .map(([k, s]) => (
                  <div key={k} className="row py-2 border-b border-slate-100">
                    <span className="truncate">{k}</span>
                    <b className="shrink-0">
                      {Math.floor(s / 60)}m {s % 60}s
                    </b>
                  </div>
                ))}
            </div>
          </>
        )}
      </section>
      <section className="card">
        <h2>Saved work</h2>
        <p>
          {pred
            ? "Latest prediction · " + pred.output.score + "%"
            : "Save an estimate in Predictor to revisit it here."}
        </p>
        {pred && (
          <button className="quiet my-3" onClick={() => apply(pred.inputs)}>
            Open saved routine
          </button>
        )}
        {latest && (
          <>
            <p>
              Exam on {latest.inputs.exam_date} · Goal {latest.output.goal}%
            </p>
            <button className="quiet mt-3" onClick={() => setView(!view)}>
              {view ? "Hide" : "See"} last plan
            </button>
            {view && (
              <div className="mt-3">
                <p>{latest.output.tip}</p>
                {Object.entries(latest.output.schedule).map(([k, v]) => (
                  <div className="row" key={k}>
                    {k}
                    <b>{v} min</b>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
