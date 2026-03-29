const express = require("express");
const axios = require("axios");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

const PAYPAL_BASE = "https://api-m.sandbox.paypal.com";
const PORT = process.env.PORT || 3000;

async function getAccessToken() {
  const response = await axios({
    method: "post",
    url: `${PAYPAL_BASE}/v1/oauth2/token`,
    auth: {
      username: process.env.PAYPAL_CLIENT_ID,
      password: process.env.PAYPAL_SECRET,
    },
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    data: "grant_type=client_credentials",
  });

  return response.data.access_token;
}

app.post("/create-order", async (req, res) => {
  try {
    const { amount, currency = "USD", jobReference } = req.body;

    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ error: "Invalid amount" });
    }

    const accessToken = await getAccessToken();

    const response = await axios({
      method: "post",
      url: `${PAYPAL_BASE}/v2/checkout/orders`,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      data: {
        intent: "CAPTURE",
        purchase_units: [
          {
            reference_id: jobReference || "JOB-REFERENCE",
            amount: {
              currency_code: currency,
              value: Number(amount).toFixed(2),
            },
          },
        ],
        payment_source: {
          paypal: {
            experience_context: {
              user_action: "PAY_NOW",
            },
          },
        },
      },
    });

    const approveLink = response.data.links?.find(
      link => link.rel === "approve" || link.rel === "payer-action"
    );

    res.json({
      orderId: response.data.id,
      status: response.data.status,
      approveUrl: approveLink ? approveLink.href : null,
      raw: response.data,
    });
  } catch (error) {
    console.error("create-order error:", error.response?.data || error.message);
    res.status(500).json({
      error: error.response?.data || error.message,
    });
  }
});

app.post("/capture-order", async (req, res) => {
  try {
    const { orderId } = req.body;

    if (!orderId) {
      return res.status(400).json({ error: "Missing orderId" });
    }

    const accessToken = await getAccessToken();

    const response = await axios({
      method: "post",
      url: `${PAYPAL_BASE}/v2/checkout/orders/${orderId}/capture`,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
    });

    res.json({
      status: response.data.status,
      capture: response.data,
    });
  } catch (error) {
    console.error("capture-order error:", error.response?.data || error.message);
    res.status(500).json({
      error: error.response?.data || error.message,
    });
  }
});

app.get("/", (req, res) => {
  res.send("PayPal sandbox backend is running.");
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
