"""Private Worker preview. Fake microphone only. No external ICE servers on loopback."""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
base = "http://127.0.0.1:3000"
shots = Path("/workspace/shared/turup")
shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',
        args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
              '--autoplay-policy=no-user-gesture-required'])
    errors=[]
    controls_only = os.getenv('VOICE_CONTROLS_ONLY')=='1'
    relay = os.getenv('VOICE_TEST_RELAY') == '1'
    if relay and controls_only:
        raise ValueError('The relay check requires two-way audio')

    # Local fixture only. Supply the same per-socket field as the Worker, without
    # changing the browser transport policy or contacting the paid provider.
    def local_turn(socket):
        upstream = socket.connect_to_server()
        def receive(payload):
            event = json.loads(payload)
            if event['type'] == 'voice_roster' and len(event['members']) > 1:
                event['turn'] = {
                    'username': 'local-qa',
                    'credential': os.environ['VOICE_TEST_PASSWORD'],
                    'urls': ['turn:127.0.0.1:34789?transport=tcp'],
                }
            socket.send(json.dumps(event))
        upstream.on_message(receive)

    def new():
        page=browser.new_context(viewport={'width':390,'height':844}).new_page()
        if relay:
            page.route_web_socket('ws://127.0.0.1:3000/ws', local_turn)
        page.set_default_timeout(22000 if relay else 10000)
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.add_init_script("""window.mics=[];window.peers=[];
            const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
            navigator.mediaDevices.getUserMedia=async c=>{
                if(window.deny)throw new DOMException('Denied','NotAllowedError');
                if (window.testTone) {
                  // Synthetic microphone. Never connect this oscillator to physical output.
                  const ctx=new AudioContext(), oscillator=ctx.createOscillator();
                  const out=ctx.createMediaStreamDestination(), gain=ctx.createGain();
                  gain.gain.value=0.45;
                  oscillator.frequency.value=2050;
                  oscillator.connect(gain).connect(out);
                  oscillator.start();
                  window.toneContext=ctx;
                  mics.push(...out.stream.getTracks());
                  return out.stream;
                }
                const s=await capture(c);mics.push(...s.getTracks());return s
            };
            window.RTCPeerConnection=class extends RTCPeerConnection {
              constructor(c){super(c);peers.push(this)}
            };""")
        return page
    def click(page,label):
        dialog=page.locator('.voice-panel[open]')
        scope=dialog if dialog.count() else page
        scope.get_by_role('button',name=label,exact=True).click()
    def no_capture(page):
        page.wait_for_function("mics.every(t=>t.readyState==='ended')")
    def receiving(page):
        page.wait_for_function("""async()=> {
            const stats=await peers[0].getStats();
            return Array.from(stats.values()).some(s=>s.type==='inbound-rtp' && s.kind==='audio' && s.packetsReceived>0 && s.totalAudioEnergy>0)
        }""")
    p,q=new(),new()
    p.goto(base+'/?game=quick-ludo')
    p.locator('#player-name-input').fill('Nila')
    p.locator('.clean-cta-host').click()
    click(p,'2P')
    code=p.locator('.room-code-badge').first.inner_text()
    q.goto(base+'/?room='+code)
    q.get_by_label('Your name',exact=True).fill('Dev')
    click(q,'Join Now')
    for page in [p,q]:
        if page==q:
            q.locator('.voice-trigger').get_by_text('1 in voice').wait_for()
            q.screenshot(path=str(shots/'voice-lobby.png'))
            assert q.evaluate('mics.length===0 && peers.length===0')
        page.locator('.voice-trigger').click()
        click(page,'Join with mic off')
        page.get_by_text('Your microphone is off').wait_for()
        assert page.evaluate('mics.length')==0
    if not controls_only:
        p.get_by_text('Connected · Mic off',exact=True).wait_for()
    else:
        p.wait_for_function("peers.length===1 && peers[0].signalingState==='stable' && peers[0].remoteDescription!==null")
    q.evaluate('window.deny=true')
    click(q,'Turn mic on')
    q.get_by_text('Microphone unavailable.',exact=False).wait_for()
    assert q.evaluate('mics.length')==0
    q.evaluate('window.deny=false')
    for page in [p,q]:
        click(page,'Turn mic on')
        page.get_by_text('Your microphone is on').wait_for()
    if not controls_only:
        receiving(p)
        receiving(q)
        print('Two-way browser audio passed')
        if relay:
            for page in [p,q]:
                path = page.evaluate("""async () => {
                    const stats = await peers[0].getStats()
                    const transport = [...stats.values()].find(s=>s.type==='transport' && s.selectedCandidatePairId)
                    const pair = stats.get(transport.selectedCandidatePairId)
                    return [pair.localCandidateId, pair.remoteCandidateId].map(id=>stats.get(id).candidateType)
                }""")
                assert 'relay' in path, 'A direct route won. Run the relay check on a restricted network.'
            print('TURN selected automatically for the audio call')
    print('Signalling, denial and explicit mic opt-in passed')
    p.screenshot(path=str(shots/'voice.png'))
    if not controls_only:
        p.locator('.voice-echo summary').click()
        click(p,'Check for echo')
        p.get_by_text('Stay quiet for six seconds',exact=False).wait_for()
        p.locator('.voice-echo button:enabled').filter(has_text='Check for echo').wait_for()
        print('Local echo check:',p.locator('.voice-echo [role=status]').inner_text())
        p.locator('.voice-echo summary').click()
    click(p,'Mute sound')
    p.wait_for_function('document.querySelector("audio").muted')
    click(p,'Hear others')
    click(p,'Mute Dev')
    p.wait_for_function('document.querySelector("audio").muted')
    click(p,'Hear Dev')
    p.wait_for_function('!document.querySelector("audio").muted')
    p.locator('.voice-echo summary').click()
    click(p,'Use nearby phone')
    no_capture(p)
    p.get_by_text('Mic and call audio are off here.',exact=False).wait_for()
    p.wait_for_function('!document.querySelector("audio") && peers.every(p=>p.signalingState==="closed")')
    q.get_by_text('In voice · 1').wait_for()
    click(p,'Join with mic off')
    p.get_by_text('Your microphone is off').wait_for()
    no_capture(p)
    if not controls_only:
        p.get_by_text('Connected · Mic on',exact=True).wait_for()
    print('Same-room teardown, other seat stays in call and muted rejoin passed')
    # Both contexts use synthetic devices. Silence the listener before injecting the tone.
    click(q,'Mute sound')
    p.evaluate('window.testTone=true')
    click(p,'Turn mic on')
    p.get_by_text('Mic muted to stop possible feedback.',exact=False).wait_for(timeout=4000)
    no_capture(p)
    p.evaluate('window.testTone=false; window.toneContext.close()')
    p.screenshot(path=str(shots/'voice-feedback.png'))
    click(p,'Close voice controls')
    p.locator('.voice-mic.feedback').click()
    p.get_by_text('Your microphone is off').wait_for()
    no_capture(p)
    click(q,'Hear others')
    print('Sustained synthetic feedback stopped capture and did not auto-resume')
    click(p,'Turn mic on')
    p.get_by_text('Your microphone is on').wait_for()
    click(p,'Mute mic')
    no_capture(p)
    for page in [p,q]:
        click(page,'Close voice controls')
    click(p,'Start Quick Ludo')
    click(p,'Roll dice')
    p.locator('.piece.movable').first.click()
    for width in [320,360,390,412,430,768,1024]:
        p.set_viewport_size({'width':width,'height':844})
        assert p.locator('.voice-dock').evaluate('el=>el.getBoundingClientRect().right<=innerWidth && el.scrollWidth<=el.clientWidth')
        assert p.locator('.social-table').evaluate('el=>el.scrollWidth<=el.clientWidth')
        assert p.locator('.social-table header').evaluate('el=>Math.abs(el.lastElementChild.getBoundingClientRect().top-el.querySelector(".voice-dock").getBoundingClientRect().top)<8')
        if width==320: p.screenshot(path=str(shots/'voice-320.png'))
    p.set_viewport_size({'width':390,'height':844})
    p.locator('.voice-mic').click()
    p.locator('.voice-mic.live').wait_for()
    p.screenshot(path=str(shots/'voice-playing.png'))
    p.locator('.voice-mic').click()
    no_capture(p)
    for page in [p,q]:
        page.locator('.voice-trigger').click()
        page.get_by_text('In voice · 2').wait_for()
    print('Mute, deafen, per-peer mute and call across game start passed')
    p.on('dialog',lambda d:d.accept())
    click(p,'Block')
    p.get_by_text('Blocked',exact=True).wait_for()
    p.wait_for_function('peers.every(p=>p.signalingState==="closed")')
    click(p,'Remove')
    q.get_by_text('The host has removed',exact=False).wait_for()
    no_capture(q)
    q.wait_for_function('peers.every(p=>p.signalingState==="closed")')
    click(p,'Turn mic on')
    p.get_by_text('Your microphone is on').wait_for()
    click(p,'Leave voice')
    no_capture(p)
    click(p,'Join with mic off')
    click(p,'Turn mic on')
    p.get_by_text('Your microphone is on').wait_for()
    p.evaluate("window.dispatchEvent(new Event('offline'))")
    no_capture(p)
    p.get_by_text('Voice stopped',exact=False).wait_for()
    click(p,'Join with mic off')
    click(p,'Turn mic on')
    p.get_by_text('Your microphone is on').wait_for()
    click(p,'Close voice controls')
    click(p,'Leave')
    p.locator('.clean-game-grid').wait_for()
    no_capture(p)
    assert not errors,errors
    print('Host removal, leave voice, game exit and microphone teardown passed')
