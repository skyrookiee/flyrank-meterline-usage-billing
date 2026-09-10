import { Metrics } from '../../src/observability/metrics';

   
                              
  
                                                                                       
                                                                                         
                                                                     
   
describe('the metrics of the service', () => {
  it('UT-OBS-01 counts a series with its labels', () => {
    const metrics = new Metrics();

    metrics.increment('http_requests_total', { method: 'GET', status: '200' });
    metrics.increment('http_requests_total', { method: 'GET', status: '200' });
    metrics.increment('http_requests_total', { method: 'POST', status: '201' });

    expect(metrics.valueOf('http_requests_total', { method: 'GET', status: '200' })).toBe(2);
    expect(metrics.valueOf('http_requests_total', { method: 'POST', status: '201' })).toBe(1);
  });

  it('UT-OBS-01 sets a gauge to the value it is given', () => {
    const metrics = new Metrics();

    metrics.set('db_pool_connections', 7);

    expect(metrics.valueOf('db_pool_connections')).toBe(7);
  });

  it('UT-OBS-01 writes the exposition a scraper reads', () => {
    const metrics = new Metrics();

    metrics.increment('meter_events_total', { dimension: 'api_call' });

    const rendered = metrics.render();

    console.log('the exposition', rendered);

    expect(rendered).toContain('# TYPE meter_events_total counter');
    expect(rendered).toContain('meter_events_total{dimension="api_call"} 1');
  });

  it('UT-OBS-01 counts a duration into the bucket it belongs to', () => {
    const metrics = new Metrics();

    metrics.observe('http_request_duration_ms', 7, { route: '/v1/usage' });
    metrics.observe('http_request_duration_ms', 700, { route: '/v1/usage' });

    const rendered = metrics.render();

    console.log('the durations', rendered);

    expect(rendered).toContain('# TYPE http_request_duration_ms histogram');
    expect(rendered).toContain('http_request_duration_ms_count{route="/v1/usage"} 2');
    expect(rendered).toContain('http_request_duration_ms_bucket{le="10",route="/v1/usage"} 1');
    expect(rendered).toContain('http_request_duration_ms_bucket{le="+Inf",route="/v1/usage"} 2');
  });

  it('UT-OBS-01 keeps the series of one label apart from another', () => {
    const metrics = new Metrics();

    metrics.increment('http_requests_total', { status: '200' });
    metrics.increment('http_requests_total', { status: '429' });

    const rendered = metrics.render();

    expect(rendered).toContain('http_requests_total{status="200"} 1');
    expect(rendered).toContain('http_requests_total{status="429"} 1');
  });
});
