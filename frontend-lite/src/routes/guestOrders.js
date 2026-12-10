const { bffFetch } = require('../bffClient');
const { bp } = require('../config');

function guestQs(token) {
  return token ? `?token=${encodeURIComponent(token)}` : '';
}

function mountGuestOrders(router) {
  router.get('/:locale/orders/guest/:id', async (req, res) => {
    const locale = req.locale;
    const id = String(req.params.id || '').trim();
    const token = String(req.query.token || '').trim();
    if (!id || !token) {
      return res.status(401).render('error', {
        title: 'Order',
        message: res.locals.t('guestOrderExpired') || 'This guest order link is missing or has expired.',
      });
    }
    let order = null;
    let tracking = null;
    let survey = null;
    try {
      const { data } = await bffFetch(`/api/orders/guest/${encodeURIComponent(id)}`, {
        query: { token },
        headers: { 'X-Guest-Order-Token': token },
      });
      order = data?.order || data;
    } catch (err) {
      return res.status(404).render('error', {
        title: '404',
        message: err.message || res.locals.t('errorGeneric'),
      });
    }
    try {
      const { data } = await bffFetch(`/api/orders/guest/${encodeURIComponent(id)}/tracking`, {
        query: { token },
        headers: { 'X-Guest-Order-Token': token },
      });
      tracking = data;
    } catch {
      tracking = null;
    }
    try {
      const { data } = await bffFetch(`/api/orders/guest/${encodeURIComponent(id)}/survey`, {
        query: { token },
        headers: { 'X-Guest-Order-Token': token },
      });
      survey = data;
    } catch {
      survey = null;
    }
    res.render('order-detail', {
      title: `${res.locals.t('orders')} #${order.orderNumber || order.id}`,
      order,
      tracking,
      survey,
      guestMode: true,
      guestToken: token,
      openSurvey: String(req.query.survey || '') === '1',
      surveyNotice: String(req.query.notice || ''),
      surveyError: String(req.query.error || ''),
    });
  });

  router.get('/:locale/orders/guest/:id/invoice', async (req, res) => {
    const id = String(req.params.id || '').trim();
    const token = String(req.query.token || '').trim();
    if (!id || !token) {
      return res.status(401).render('error', {
        title: 'Invoice',
        message: res.locals.t('guestOrderExpired') || 'This guest order link is missing or has expired.',
      });
    }
    let order = null;
    try {
      const { data } = await bffFetch(`/api/orders/guest/${encodeURIComponent(id)}`, {
        query: { token },
        headers: { 'X-Guest-Order-Token': token },
      });
      order = data?.order || data;
    } catch (err) {
      return res.status(404).render('error', {
        title: '404',
        message: err.message || res.locals.t('errorGeneric'),
      });
    }
    res.render('invoice', {
      title: `${res.locals.t('invoice')} #${order.orderNumber || order.id}`,
      order,
      hideChrome: true,
      guestMode: true,
      guestToken: token,
    });
  });

  router.post('/:locale/orders/guest/:id/survey', async (req, res) => {
    const locale = req.locale;
    const id = String(req.params.id || '').trim();
    const token = String(req.body.token || req.query.token || '').trim();
    const dest = `${bp(`/${locale}/orders/guest/${id}`)}${guestQs(token)}`;
    try {
      await bffFetch(`/api/orders/guest/${encodeURIComponent(id)}/survey`, {
        method: 'POST',
        headers: { 'X-Guest-Order-Token': token },
        body: {
          token,
          productSatisfaction: Number(req.body.productSatisfaction),
          serviceSatisfaction: Number(req.body.serviceSatisfaction),
          paymentConvenience: Number(req.body.paymentConvenience),
          codExperience: req.body.codExperience ? Number(req.body.codExperience) : null,
          deliveryExperience: Number(req.body.deliveryExperience),
          comments: String(req.body.comments || '').trim(),
        },
      });
      return res.redirect(
        `${dest}${dest.includes('?') ? '&' : '?'}survey=1&notice=${encodeURIComponent(res.locals.t('surveyContinue') || 'Continue to product reviews')}`,
      );
    } catch (err) {
      return res.redirect(
        `${dest}${dest.includes('?') ? '&' : '?'}survey=1&error=${encodeURIComponent(err.message || res.locals.t('errorGeneric'))}`,
      );
    }
  });

  router.post('/:locale/checkout/retry-pay-guest', async (req, res) => {
    const locale = req.locale;
    const orderId = String(req.body.orderId || '').trim();
    const token = String(req.body.token || '').trim();
    const email = String(req.body.email || '').trim();
    const destFail = `${bp(`/${locale}/orders/guest/${encodeURIComponent(orderId)}`)}${guestQs(token)}`;
    if (!orderId || !email) {
      return res.redirect(`${destFail}${destFail.includes('?') ? '&' : '?'}error=${encodeURIComponent('Missing order for payment retry')}`);
    }
    try {
      const { data } = await bffFetch('/api/payments/sslcommerz/initiate-guest', {
        method: 'POST',
        body: { orderId, guestEmail: email },
      });
      const raw =
        data?.redirectUrl ??
        data?.GatewayPageURL ??
        data?.gatewayPageURL ??
        data?.url;
      const gatewayUrl = typeof raw === 'string' ? raw : '';
      if (!gatewayUrl) throw new Error('Payment gateway URL missing');
      return res.redirect(302, gatewayUrl);
    } catch (err) {
      return res.redirect(
        `${destFail}${destFail.includes('?') ? '&' : '?'}error=${encodeURIComponent(err.message || 'Payment failed')}`,
      );
    }
  });
}

module.exports = { mountGuestOrders };
