"""Isolated browser tests with a real Turup server. Google transport is stubbed only in --cast mode."""
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("TURUP_LOCAL_URL", "http://127.0.0.1:3011")
shots = Path(os.getenv("TURUP_SHOTS", "/workspace/shared/turup/tv"))
shots.mkdir(exist_ok=True, parents=True)
channel = "urn:x-cast:app.turup.table"


def open_lobby(phone, fragment=""):
    phone.goto(base + "/" + fragment)
    if fragment:
        phone.get_by_text("TV code ready.", exact=False).wait_for()
    phone.locator("#player-name-input").fill("Nila")
    phone.locator(".clean-cta-host").click()
    phone.locator(".room-code-badge").first.wait_for()
    if not fragment:
        phone.get_by_text("Play on TV", exact=False).first.click()
    expect(phone.get_by_label("TV code", exact=True)).to_be_visible()


def saved_flow(phone, tv, name):
    if name == "chromium":
        phone.context.grant_permissions(["clipboard-read", "clipboard-write"])
    tv.goto(base + "/tv/")
    code = tv.get_by_test_id("tv-code").inner_text().replace(" ", "")
    open_lobby(phone, "#screen=" + code)
    assert not phone.locator(".cast-choice").count()
    if name == "chromium":
        phone.get_by_text("Copy TV link", exact=True).click()
        phone.get_by_text("Copied. Paste into your TV remote app.").wait_for()
        assert phone.evaluate("navigator.clipboard.readText()") == base + "/tv/"
    phone.get_by_label("Remember this TV", exact=False).check()
    phone.get_by_label("Show the player join QR", exact=False).check()
    phone.get_by_text("Pair TV", exact=True).click()
    tv.get_by_text("Remember phone", exact=True).wait_for()
    if name == "chromium":
        expect(tv.get_by_text("Remember phone", exact=True)).to_be_focused()
        assert tv.locator(".turup-tv").evaluate("el=>el.scrollHeight<=el.clientHeight+1")
        tv.screenshot(path=str(shots / "save-confirm.png"))
    tv.get_by_text("Remember phone", exact=True).click()
    tv.get_by_text("Forget phone", exact=True).wait_for()
    expect(tv.locator(".tv-ticket")).to_be_visible()
    phone.get_by_text("TV connected", exact=False).first.click()
    phone.get_by_text("Disconnect all screens", exact=True).click()
    tv.get_by_test_id("tv-code").wait_for()
    phone.get_by_text("Leave Table", exact=True).first.click()
    phone.locator(".clean-cta-host").wait_for()
    tv.reload()
    tv.get_by_test_id("tv-code").wait_for()
    open_lobby(phone)
    button = phone.get_by_text("Connect saved TV", exact=True)
    expect(button).to_be_visible()
    if name == "chromium":
        phone.screenshot(path=str(shots / "saved-phone.png"))
        tv.screenshot(path=str(shots / "saved-tv.png"))
    button.click()
    tv.locator(".tv-roster").wait_for()
    expect(tv.locator(".tv-ticket")).to_have_count(0)
    assert not tv.locator(".tv-save").count()
    tv.get_by_text("Forget phone", exact=True).click()
    tv.get_by_test_id("tv-code").wait_for()
    button.click()
    phone.get_by_text("Open Turup TV on your saved screen", exact=False).wait_for()
    phone.get_by_text("Forget TV", exact=True).click()
    expect(button).to_have_count(0)
    assert not phone.evaluate("localStorage.getItem('turup_tv_link_host')")
    assert not tv.evaluate("localStorage.getItem('turup_tv_link_display')")
    phone.evaluate("""() => {
      localStorage.setItem('turup_tv_link_host', JSON.stringify({link:crypto.randomUUID(),until:Date.now()-1}));
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    assert not phone.evaluate("localStorage.getItem('turup_tv_link_host')")
    assert not phone.locator("script[src*='gstatic.com']").count()
    print(name, "two-device consent, fresh room, reload, reconnect, private defaults and forgetting passed")


# Emulate the documented CAF interfaces. The receiver and phone run their own production bundles,
# isolated storage, actual /ws sockets and different browser contexts.
sender = """
window.chrome.cast = {AutoJoinPolicy:{PAGE_SCOPED:'page'}};
window.messages = [];
const session = {
  addMessageListener(channel,fn){window.receive=fn;},
  removeMessageListener(channel,fn){window.receive=null;},
  async sendMessage(channel,data){window.messages.push({channel,data});}
};
const context = {
  setOptions(o){window.opts=o;},
  async requestSession(){if(!navigator.userActivation.isActive) throw Error('missing tap');},
  getCurrentSession(){return session;}
};
window.cast={framework:{CastContext:{getInstance:()=>context}}};
window.__onGCastApiAvailable(true);
"""
receiver = """
window.responses=[];
const receiver = {
  addCustomMessageListener(channel,fn){window.request=fn;},
  sendCustomMessage(channel,id,data){window.responses.push({channel,id,data});},
  start(options){window.receiverOptions=options;},
  stop(){window.stopped=true;}
};
window.cast={framework:{CastReceiverContext:{getInstance:()=>receiver},system:{MessageType:{JSON:'JSON'}}}};
"""


def cast_flow(phone, tv):
    loads = []
    def intercept(route):
        url = route.request.url
        loads.append(url)
        route.fulfill(content_type="text/javascript", body=receiver if "caf_receiver" in url else sender)
    for page in [phone, tv]:
        page.route("https://www.gstatic.com/**", intercept)
    phone.add_init_script("window.PresentationRequest ??= class {};")
    open_lobby(phone)
    assert not loads
    phone.get_by_role("button", name="Enable Google Cast").click()
    phone.get_by_role("button", name="Choose TV").wait_for()
    assert len(loads) == 1
    assert phone.evaluate("opts.receiverApplicationId") == "ABC12345"
    phone.screenshot(path=str(shots / "cast-test.png"))
    phone.get_by_role("button", name="Choose TV").click()
    phone.wait_for_function("window.messages?.length")
    req = phone.evaluate("messages[0]")
    assert req["channel"] == channel and set(req["data"]) == {"type", "origin", "nonce"}
    tv.goto(base + "/tv/cast/")
    tv.get_by_test_id("tv-code").wait_for()
    tv.wait_for_function("window.receiverOptions")
    assert len(loads) == 2
    assert tv.evaluate("receiverOptions.customNamespaces")[channel] == "JSON"
    tv.evaluate("d=>window.request({senderId:'phone',data:{...d,origin:'https://other.invalid'}})", req["data"])
    assert not tv.evaluate("responses.length")
    tv.evaluate("d=>window.request({senderId:'phone',data:d})", req["data"])
    reply = tv.evaluate("responses[0]")
    assert reply["id"] == "phone" and reply["channel"] == channel
    assert set(reply["data"]) == {"type","nonce","code"}
    phone.evaluate("r=>window.receive(r.channel, {...r.data,nonce:'stale'})", reply)
    assert phone.evaluate("!!window.receive")
    phone.evaluate("r=>window.receive(r.channel, JSON.stringify(r.data))", reply)
    tv.locator(".tv-roster").wait_for()
    expect(tv.locator(".tv-ticket")).to_have_count(0)
    phone.get_by_text("Start 28", exact=False).first.click()
    phone.locator(".pocket").wait_for()
    tv.locator(".tv-felt").wait_for()
    assert not tv.locator(".pocket").count()
    phone.get_by_label("Table menu").click()
    phone.get_by_label("Disconnect all screens").click()
    tv.wait_for_function("window.stopped")
    fallback = phone.context.browser.new_page()
    fallback.route("https://www.gstatic.com/**", lambda route: route.abort())
    fallback.add_init_script("window.PresentationRequest ??= class {};")
    open_lobby(fallback)
    fallback.get_by_role("button", name="Enable Google Cast").click()
    fallback.get_by_text("Couldn’t connect.", exact=False).wait_for(timeout=5000)
    expect(fallback.get_by_label("TV code", exact=True)).to_be_enabled()
    print("Mock Google Cast transport passed with real browser game and room server")


with sync_playwright() as pw:
    for engine in os.getenv("BROWSERS", "chromium").split():
        opts = dict(executable_path="/usr/bin/chromium", args=["--no-sandbox"]) if engine=="chromium" else {}
        browser = getattr(pw, engine).launch(**opts)
        phone = browser.new_page(viewport=dict(width=360,height=800))
        tv = browser.new_page(viewport=dict(width=1280,height=720))
        errors = []
        for page in [phone,tv]:
            page.set_default_timeout(10000)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("dialog", lambda dialog: dialog.accept())
        if "--cast" in sys.argv:
            cast_flow(phone, tv)
        else:
            saved_flow(phone, tv, engine)
        assert not errors, errors
        browser.close()
