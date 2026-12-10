const { bffSend } = require('../bffClient');

function mountTracking(router) {
  router.post('/:locale/tracking/capi', async (req, res) => {
    try {
      const data = await bffSend('POST', '/api/tracking/capi', req.body || {});
      res.json(data || { ok: true });
    } catch (err) {
      res.status(err.status || 502).json({ ok: false, error: err.message || 'capi_proxy_failed' });
    }
  });
}

module.exports = { mountTracking };
