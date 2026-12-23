"""Import daily Project=Atlas costs without giving the web runtime billing access."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from release import s, out

def sync():
    end = datetime.now(timezone.utc).date()
    result = s.client('ce', region_name='us-east-1').get_cost_and_usage(
        TimePeriod={'Start': str(end-timedelta(days=7)), 'End': str(end)},
        Granularity='DAILY', Metrics=['UnblendedCost'],
        Filter={'Tags': {'Key':'Project', 'Values':['Atlas']}},
    )
    table = s.resource('dynamodb').Table(out['Table'])
    for row in result['ResultsByTime']:
        cost = row['Total']['UnblendedCost']
        if cost['Unit'] != 'USD' or not Decimal(cost['Amount']):
            continue
        day = row['TimePeriod']['Start']
        table.put_item(Item={'pk':'billing','sk':day,'usd':format(Decimal(cost['Amount']),'.4f')})
        print('Imported', day)

if __name__ == '__main__':
    sync()
