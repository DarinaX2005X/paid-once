"""End-to-end local sandbox. Only the request locator crosses profiles."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from datetime import datetime, timezone
from time import monotonic
import subprocess, uuid, re, hashlib, tempfile, os

HERE = Path(__file__).resolve().parent
TEMP = tempfile.TemporaryDirectory()
os.environ["SHOAL_TRIAL_DIR"] = TEMP.name
SHOP = "http://127.0.0.4:17461"
WALLET = "http://127.0.0.5:17462"
TITLE = 'North Inlet · Sheet 07'
run = 'trial-'+uuid.uuid4().hex[:12]

def log(*args):
    print(datetime.now(timezone.utc).isoformat(timespec='seconds'),*args,flush=True)

def start():
    p = subprocess.Popen(['node','server.mjs',run],cwd=HERE,
                         stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    assert p.stdout.readline().strip()==f'Ready {SHOP} {WALLET}'
    log('Service ready')
    return p

def command(line, expected=None):
    process.stdin.write(line+'\n')
    process.stdin.flush()
    if expected:
        assert process.stdout.readline().strip()==expected
    else:
        assert process.wait(timeout=5)==0

def browser_page():
    p=browser.new_context().new_page()
    p.set_default_timeout(20000)
    p.goto(SHOP)
    return p

def click(p, label):
    p.get_by_role('button',name=label,exact=True).click()

def check_http(p, expected):
    response=p.context.request.get(SHOP+'/sheet.svg')
    assert response.status==expected, (response.status,expected)
    assert 'no-store' in response.headers['cache-control']
    if expected==200:
        assert response.headers['content-type'].startswith('image/svg+xml')
        return response.body()
    assert b'<svg' not in response.body()

def challenge(p, destination, suffix=None):
    link=p.get_by_role('link',name='Open test wallet in a new tab')
    link.wait_for()
    p.locator('#desk canvas').wait_for()
    code=p.locator('.po-code').inner_text()
    assert TITLE in p.locator('.po-body').inner_text()
    href=link.get_attribute('href')
    assert href.startswith(WALLET+'/#')
    # Navigate the original wallet page via its home to avoid a fragment-only navigation.
    destination.goto('about:blank')
    destination.goto(href)
    destination.get_by_text(code,exact=True).wait_for()
    ticket=destination.locator('.ticket').inner_text()
    assert SHOP.split('//')[1] in ticket and TITLE in ticket and '14 days' in ticket
    if suffix:
        options=destination.locator('select option').all_text_contents()
        assert len(options)==2
        idx=next(i for i,txt in enumerate(options) if txt.endswith(suffix))
        destination.locator('select').select_option(index=idx)

def grant(p,expect=None,restart=False):
    global process
    click(wallet,'Approve access')
    wallet.get_by_text('Finish in your browser',exact=True).wait_for()
    assert SHOP in wallet.locator('.finish-warning').inner_text()
    entry=p.get_by_label('8-digit finish code')
    entry.wait_for()
    assert SHOP in p.locator('.po-body').inner_text()
    assert entry.input_value()==''
    check_http(p,403)
    log('Wallet approved, blank finish field, protected file still 403')
    if restart:
        command('quit')
        process=start()
        p.reload()
        entry.wait_for()
        assert entry.input_value()==''
        check_http(p,403)
        log('Pending approval survived restart and page reload, still 403')
    # Operate the two UI controls in memory. Log neither locator nor digits.
    value=wallet.locator('output.finish-code').inner_text()
    assert re.fullmatch(r'\d{4} \d{4}',value)
    try:
        entry.fill(value)
        click(p,'Confirm access')
    except Exception:
        raise RuntimeError('Finish input failed') from None
    finally:
        del value
    click(wallet,'Hide code')
    wallet.get_by_text('Finish code hidden',exact=True).wait_for()
    assert wallet.locator('output.finish-code').count()==0
    p.locator('#plate:not([hidden])').wait_for()
    p.wait_for_function("document.querySelector('#plate img').naturalWidth > 0")
    data=check_http(p,200)
    deadline=p.locator('time').inner_text()
    if expect is not None:
        assert (data,deadline)==expect
    return data, deadline

def buy(p,name):
    click(p,'Buy map')
    challenge(p,wallet)
    click(wallet,'Save purchase')
    text=wallet.get_by_text(re.compile('Order ending')).inner_text()
    suffix=text[-6:]
    check_http(p,403)
    before=datetime.now(timezone.utc).timestamp()
    click(p,'Simulate payment')
    challenge(p,wallet,suffix if name=='B' else None)
    check_http(p,403)
    data,end=grant(p)
    deadline=datetime.fromisoformat(end.replace('Z','+00:00')).timestamp()
    assert before<=deadline-14*86400<=datetime.now(timezone.utc).timestamp()
    log(name,'403 after enrollment and after payment before authorization, then 200 after finish, 14-day deadline',end,'SHA256',hashlib.sha256(data).hexdigest())
    return (data,end),suffix

def restore(suffix,expected=None,denial=None,without_key=False):
    p=browser_page()
    check_http(p,403)
    click(p,'Restore purchase')
    if without_key:
        wrong=p.context.new_page()
        wrong.set_default_timeout(20000)
        challenge(p,wrong)
        wrong.get_by_text(re.compile('Use the browser profile that saved')).wait_for()
        assert not wrong.get_by_role('button',name='Approve access').count()
        check_http(p,403)
        log('Fresh wallet lacks key, no approval button, HTTP 403')
        wrong.close()
    challenge(p,wallet,suffix)
    if denial:
        click(wallet,'Approve access')
        wallet.get_by_text(re.compile(denial)).wait_for()
        p.get_by_text('Access unavailable',exact=True).wait_for()
        check_http(p,403)
        log('Fresh restore refused by wallet and shop, HTTP 403',denial)
        p.context.close()
        return
    grant(p,expected,restart=without_key)
    log('Fresh profile 403 -> 200, same file bytes and original deadline',hashlib.sha256(expected[0]).hexdigest())
    return p

started=monotonic()
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(args=['--no-proxy-server'])
    log('Chromium',browser.version,'sandbox',run)
    process=start()
    try:
        shop=browser_page()
        wallet=shop.context.new_page()
        wallet.set_default_timeout(20000)
        check_http(shop,403)
        a,key_a=buy(shop,'A')
        click(shop,'End session')
        shop.get_by_role('button',name='Buy map').wait_for()
        check_http(shop,403)
        b,key_b=buy(shop,'B')
        assert a[0]!=b[0] and key_a!=key_b
        shop.close()
        command('quit')
        process=start()
        old=restore(key_a,a,without_key=True)
        new=restore(key_b,b)
        license_a=re.search(rb'NI-[0-9A-F]{12}',a[0])[0].decode()
        command('cancel '+license_a,'Cancelled')
        check_http(old,403)
        assert check_http(new,200)==b[0]
        log('A revoked by publisher, existing A browser 403 while B still 200')
        restore(key_a,denial='merchant has revoked')
        command('advance 13','Advanced')
        check_http(new,403)
        log('Day 13 prior B session expired, HTTP 403')
        last=restore(key_b,b)
        command('advance 1','Advanced')
        check_http(last,403)
        log('Day 14 B now locked, HTTP 403')
        restore(key_b,denial='original access period is over')
        log('Browser assertions passed')
    finally:
        browser.close()
        if process.poll() is None:
            command('quit')

# Closed-store checks for this disposable run. No key material or order data is printed.
for filename in ['rights.db','issuer.db']:
    content=(Path(TEMP.name)/run/filename).read_bytes()
    assert len(content)>1024
    assert not content.startswith(b'SQLite format 3\0')
    assert TITLE.encode() not in content and b'north-inlet-25k' not in content
    assert license_a.encode() not in content and b'<svg' not in content
    log(filename,'bytes',len(content),'plaintext SQLite header, SKU, title, license A and SVG tag absent')
TEMP.cleanup()
log('PASS in',round(monotonic()-started,1),'seconds')
