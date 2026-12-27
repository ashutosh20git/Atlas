"""Count visitors and page loads from Amplify Hosting access logs.

Operator-run tool, not part of the Lambda. Amplify keeps the access logs of the app and hands them
out as CloudFront-format CSV, at most two weeks per request. This script downloads them in short
windows, keeps HTML page loads of people (not bots, not files, not API calls) and counts distinct
client addresses per UTC day. See aws/README.md for what the numbers mean and where they fall short.

  python aws/visitors.py --days 7
  python aws/visitors.py --start 2026-12-01 --end 2026-12-14 --refresh
"""
import argparse
import csv
import gzip
import io
import re
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_ID = 'd12nwl5twnk5zp'
DOMAIN = 'atlas-agents.d12nwl5twnk5zp.amplifyapp.com'
OWN_HOSTS = {DOMAIN, 'www.' + DOMAIN}
CHUNK_DAYS = 7

# Column order of CloudFront standard logs, used only when a file has no #Fields: line.
DEFAULT_FIELDS = ['date', 'time', 'x-edge-location', 'sc-bytes', 'c-ip', 'cs-method', 'cs(Host)',
    'cs-uri-stem', 'sc-status', 'cs(Referer)', 'cs(User-Agent)', 'cs-uri-query', 'cs(Cookie)',
    'x-edge-result-type', 'x-edge-request-id', 'x-host-header', 'cs-protocol', 'cs-bytes',
    'time-taken', 'x-forwarded-for', 'ssl-protocol', 'ssl-cipher', 'x-edge-response-result-type',
    'cs-protocol-version', 'fle-status', 'fle-encrypted-fields', 'c-port', 'time-to-first-byte',
    'x-edge-detailed-result-type', 'sc-content-type', 'sc-content-len', 'sc-range-start',
    'sc-range-end']

# Link previews, crawlers and command-line clients. A missing user agent counts as a bot too.
BOTS = re.compile(r'bot|crawl|spider|slurp|facebookexternalhit|whatsapp|slackbot|twitterbot|'
    r'discordbot|telegrambot|embedly|preview|curl|wget|python-|headless|go-http-client|okhttp|'
    r'axios|node-fetch|libwww|scrapy|java/|apache-httpclient', re.I)

# Files and guesses for files. The app answers every unknown path with the HTML page, so a browser
# asking for an icon or robots.txt would otherwise look like a page load when the response type is missing.
NOT_PAGES = re.compile(r'^/(?:app\.js|app\.css|atlas\.svg|atlas-preview\.png|part-[A-Z0-9]{8}\.js|'
    r'preview/[a-f0-9-]{36}\.jpg|favicon\.ico|apple-touch-icon[^/]*\.png|robots\.txt|'
    r'sitemap\.xml|manifest\.webmanifest)$')


def windows(start, end, days=CHUNK_DAYS):
    """Split a time range into pieces of at most days days."""
    at = start
    while at < end:
        until = min(at + timedelta(days=days), end)
        yield at, until
        at = until


def cached(folder, start, end):
    """Bytes of the downloaded files that together cover the range exactly, or None."""
    if not folder.is_dir():
        return None
    pieces = []
    for path in sorted(folder.glob('*.csv')):
        try:
            a, b = (datetime.strptime(x, '%Y%m%dT%H%MZ').replace(tzinfo=timezone.utc) for x in path.stem.split('_'))
        except ValueError:
            continue
        if start <= a < b <= end and path.stat().st_size:
            pieces.append((a, b, path))
    pieces.sort(key=lambda x: (x[0], -x[1].timestamp()))
    at, files = start, []
    for a, b, path in pieces:
        if a < at:
            continue
        if a > at:
            return None
        files.append(path.read_bytes())
        at = b
    return files if files and at == end else None


def fetch(client, start, end, folder, refresh=False, log=print):
    """Raw log files for the range, from the local cache or from Amplify.
    Amplify can refuse a busy window; split it until it answers."""
    span = f'{start:%Y-%m-%d %H:%M} to {end:%Y-%m-%d %H:%M} UTC'
    if not refresh:
        files = cached(folder, start, end)
        if files:
            log(f'  {span}: {sum(len(x) for x in files):,} bytes (cached)')
            return files
    try:
        url = client.generate_access_logs(appId=APP_ID, domainName=DOMAIN, startTime=start, endTime=end)['logUrl']
        with urllib.request.urlopen(url, timeout=180) as answer:
            data = answer.read()
        if not data:
            log(f'  {span}: no requests')
            return [b'']
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f'{start:%Y%m%dT%H%MZ}_{end:%Y%m%dT%H%MZ}.csv').write_bytes(data)
        log(f'  {span}: {len(data):,} bytes')
        return [data]
    except Exception as err:
        if end - start <= timedelta(days=1) or 'time range' not in str(err).lower():
            raise
        middle = start + (end - start) / 2
        log(f'  Amplify asked to reduce the time range; splitting at {middle:%Y-%m-%d %H:%M} UTC')
        return fetch(client, start, middle, folder, refresh, log) + fetch(client, middle, end, folder, refresh, log)


def parse_log(data):
    """Rows of one CSV file. Names come from a #Fields: line or the first header row; values are URL-encoded."""
    if data[:2] == b'\x1f\x8b':
        data = gzip.decompress(data)
    text = data.decode('utf-8-sig', 'replace')
    fields, lines = None, []
    for line in io.StringIO(text):
        line = line.rstrip('\r\n')
        if not line:
            continue
        if line.startswith('#'):
            head, sep, rest = line[1:].partition(':')
            if sep and head.strip().lower() == 'fields':
                fields = re.split(r'[\s,]+', rest.strip())
            continue
        lines.append(line)
    names = [x.strip() for x in (fields or DEFAULT_FIELDS) if x.strip()]
    everything = list(csv.reader(lines))
    # Amplify's CSV has no #Fields: line; its first row is a header with escaped names, such as cs\(Host\).
    if everything and [x.strip().lower() for x in everything[0][:2]] == ['date', 'time']:
        names = [x.strip().replace('\\', '') for x in everything[0]]
        everything = everything[1:]
    rows = []
    for values in everything:
        if not values:
            continue
        if len(values) != len(names):
            values = (values + [''] * len(names))[:len(names)]
        rows.append({name.lower(): clean(value) for name, value in zip(names, values)})
    return rows


def clean(value):
    """A log value: URL-encoded, with equals signs and parentheses also written as \\=, \\( and \\)."""
    return urllib.parse.unquote(value).replace('\\=', '=').replace('\\(', '(').replace('\\)', ')')


def is_page(row):
    """Whether this request fetched an HTML page for a person."""
    if (row.get('cs-method') or '').upper() != 'GET':
        return False
    if row.get('sc-status') not in ('200', '304'):
        return False
    agent = row.get('cs(user-agent)', '')
    if not agent or BOTS.search(agent):
        return False
    # The app answers unknown paths with the HTML page, so a browser asking for an icon or a
    # crawler asking for robots.txt gets text/html and must still stay out.
    path = (row.get('cs-uri-stem') or '').split('?', 1)[0]
    if path.startswith('/api/') or NOT_PAGES.match(path):
        return False
    kind = (row.get('sc-content-type') or '').lower()
    return not kind or kind.startswith('text/html')


def summarize(files):
    """Per-day visitors and page loads, plus the busiest pages and referring sites."""
    days = defaultdict(lambda: {'ips': set(), 'loads': 0})
    pages, referrers = Counter(), Counter()
    for data in files:
        for row in parse_log(data):
            if not is_page(row):
                continue
            day = row.get('date', '')
            if not day:
                continue
            ip, path = row.get('c-ip', ''), (row.get('cs-uri-stem') or '/').split('?', 1)[0]
            days[day]['ips'].add(ip)
            days[day]['loads'] += 1
            pages[path] += 1
            host = urllib.parse.urlsplit(row.get('cs(referer)', '')).netloc.lower()
            if host and host not in OWN_HOSTS:
                referrers[host] += 1
    daily = {day: {'visitors': len(x['ips']), 'loads': x['loads']} for day, x in days.items()}
    return daily, pages, referrers


def range_of(args, today):
    """The first and last UTC day wanted, inclusive, and the moment the last day ends."""
    now = datetime.now(timezone.utc)
    if bool(args.start) != bool(args.end):
        raise SystemExit('Use both --start and --end, or neither and --days.')
    if args.start:
        try:
            first, last = date.fromisoformat(args.start), date.fromisoformat(args.end)
        except ValueError:
            raise SystemExit('Give dates as YYYY-MM-DD.')
        if first > last:
            raise SystemExit('--start must not be after --end.')
        if first > today:
            raise SystemExit('Those days are still in the future.')
        last = min(last, today)
    else:
        if args.days < 1:
            raise SystemExit('--days must be at least 1.')
        last = today - timedelta(days=1)
        first = last - timedelta(days=args.days - 1)
    start = datetime.combine(first, time(), tzinfo=timezone.utc)
    end = datetime.combine(last + timedelta(days=1), time(), tzinfo=timezone.utc)
    if end > now:
        end = now
    return first, last, start, end


def report(first, last, daily, pages, referrers, out=None):
    print()
    print(f'{"Date":<12}{"Visitors":>10}{"Page loads":>13}')
    total_visitors = total_loads = 0
    for i in range((last - first).days + 1):
        day = (first + timedelta(days=i)).isoformat()
        found = daily.get(day, {'visitors': 0, 'loads': 0})
        total_visitors += found['visitors']
        total_loads += found['loads']
        mark = '  (so far)' if day >= datetime.now(timezone.utc).date().isoformat() else ''
        print(f'{day:<12}{found["visitors"]:>10,}{found["loads"]:>13,}{mark}')
    print(f'{"Total":<12}{total_visitors:>10,}{total_loads:>13,}')
    if pages:
        print('\nTop pages (page loads)')
        for path, n in pages.most_common(10):
            print(f'{n:>7,}  {path}')
    if referrers:
        print('\nTop referring sites (page loads)')
        for host, n in referrers.most_common(10):
            print(f'{n:>7,}  {host}')
    print('\nA visitor is a distinct client IP address with at least one HTML page load that UTC day.')
    print('Bots, files and API calls are left out. Behind one network several people count as one;')
    print('the same person on two networks counts twice. A total adds the days, so a returning')
    print('visitor counts again on each day. Amplify logs can arrive up to an hour late.')
    if out:
        out = Path(out)
        out.parent.mkdir(parents=True, exist_ok=True)
        with out.open('w', newline='', encoding='utf-8') as file:
            writer = csv.writer(file)
            writer.writerow(['date', 'visitors', 'page_loads'])
            for i in range((last - first).days + 1):
                day = (first + timedelta(days=i)).isoformat()
                found = daily.get(day, {'visitors': 0, 'loads': 0})
                writer.writerow([day, found['visitors'], found['loads']])
        print(f'Saved {out}')


def main(argv=None):
    parser = argparse.ArgumentParser(description='Count visitors and page loads from Amplify Hosting access logs.')
    parser.add_argument('--days', type=int, default=7, help='last complete UTC days to count (default 7)')
    parser.add_argument('--start', help='first UTC day, YYYY-MM-DD')
    parser.add_argument('--end', help='last UTC day, YYYY-MM-DD (included)')
    parser.add_argument('--profile', default='atlas', help='AWS CLI profile (default atlas)')
    parser.add_argument('--region', default='ap-south-1', help='AWS region (default ap-south-1)')
    parser.add_argument('--cache', default=str(ROOT / 'visitors'), help='folder for downloaded CSV files')
    parser.add_argument('--refresh', action='store_true', help='download again instead of using cached files')
    parser.add_argument('--out', help='also save the daily table to this CSV file')
    args = parser.parse_args(argv)

    today = datetime.now(timezone.utc).date()
    first, last, start, end = range_of(args, today)
    print(f'Amplify access logs - app {APP_ID} - {first} to {last} UTC', flush=True)
    if end > datetime.now(timezone.utc) - timedelta(hours=2):
        print('Note: the range ends less than two hours ago, and logs can arrive up to an hour late.')

    try:
        import boto3
        client = boto3.Session(profile_name=args.profile, region_name=args.region).client('amplify')
    except Exception as err:
        raise SystemExit(f'Could not start an AWS session with profile {args.profile!r}: {err}')

    files = []
    for at, until in windows(start, end):
        try:
            files += fetch(client, at, until, Path(args.cache) / 'raw', args.refresh)
        except Exception as err:
            raise SystemExit(f'Could not download logs for {at:%Y-%m-%d %H:%M} to {until:%Y-%m-%d %H:%M} UTC: {err}')

    daily, pages, referrers = summarize(files)
    report(first, last, daily, pages, referrers, args.out)


if __name__ == '__main__':
    main()
