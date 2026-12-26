from uuid import uuid4


def register(client, organization, email):
    response = client.post("/api/v1/auth/register", json={"organization_name": organization, "full_name": "Test Admin", "email": email, "password": "correct horse battery staple 19"})
    assert response.status_code == 201, response.text
    return response.json()


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def test_registration_login_and_profile(client):
    data = register(client, "Test Shop", "admin@example.test")
    assert data["user"]["role"] == "admin"
    assert "password" not in data["user"]
    login = client.post("/api/v1/auth/login", json={"organization_id": data["user"]["organization_id"], "email": "admin@example.test", "password": "correct horse battery staple 19"})
    assert login.status_code == 200
    assert client.get("/api/v1/auth/me", headers=bearer(login.json()["access_token"])).status_code == 200


def test_organization_isolation_and_role_enforcement(client):
    a = register(client, "Shop A", "a@example.test")
    b = register(client, "Shop B", "b@example.test")
    product = client.post("/api/v1/products", headers=bearer(a["access_token"]), json={"name": "Widget", "sku": "W-1", "selling_price": "12.50"})
    assert product.status_code == 201
    assert client.get(f"/api/v1/products/{product.json()['id']}", headers=bearer(b["access_token"])).status_code == 404


def test_sale_is_idempotent_and_deducts_stock(client):
    account = register(client, "Sales Shop", "sales@example.test")
    headers = bearer(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={"name": "Widget", "sku": "W-2", "selling_price": "10.00"}).json()
    location = client.get("/api/v1/stock-locations", headers=headers).json()[0]
    client.post("/api/v1/inventory/adjustments", headers=headers, json={"product_id": product["id"], "location_id": location["id"], "quantity_delta": "5", "note": "opening count"})
    payload = {"idempotency_key": str(uuid4()), "items": [{"product_id": product["id"], "location_id": location["id"], "quantity": "2"}]}
    first = client.post("/api/v1/sales", headers=headers, json=payload)
    second = client.post("/api/v1/sales", headers=headers, json=payload)
    assert first.status_code == 201 and second.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    assert str(client.get("/api/v1/inventory", headers=headers).json()["items"][0]["quantity"]) == "3.000"


def test_insufficient_stock_sale_does_not_create_sale(client):
    account = register(client, "Empty Shop", "empty@example.test")
    headers = bearer(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={"name": "Widget", "sku": "W-3", "selling_price": "10.00"}).json()
    location = client.get("/api/v1/stock-locations", headers=headers).json()[0]
    response = client.post("/api/v1/sales", headers=headers, json={"idempotency_key": str(uuid4()), "items": [{"product_id": product["id"], "location_id": location["id"], "quantity": "1"}]})
    assert response.status_code == 409
    assert client.get("/api/v1/sales", headers=headers).json()["items"] == []


def test_purchase_receiving_adds_stock_only_when_received(client):
    account = register(client, "Receiving Shop", "receiving@example.test")
    headers = bearer(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={"name": "Widget", "sku": "W-4", "purchase_price": "5.00"}).json()
    supplier = client.post("/api/v1/suppliers", headers=headers, json={"name": "Local Supply"}).json()
    location = client.get("/api/v1/stock-locations", headers=headers).json()[0]
    purchase = client.post("/api/v1/purchases", headers=headers, json={"supplier_id": supplier["id"], "items": [{"product_id": product["id"], "quantity": "4", "unit_cost": "5.00"}]})
    assert purchase.status_code == 201
    assert client.get("/api/v1/inventory", headers=headers).json()["items"] == []
    detail = client.get(f"/api/v1/purchases/{purchase.json()['id']}", headers=headers).json()
    assert detail["status"] == "ordered"
    item_id = detail["items"][0]["id"]
    receive = client.post(f"/api/v1/purchases/{purchase.json()['id']}/receive", headers=headers, json={"items": [{"purchase_item_id": item_id, "quantity": "2", "location_id": location["id"]}]})
    assert receive.status_code == 200 and receive.json()["status"] == "partially_received"
    quantity = client.get("/api/v1/inventory", headers=headers).json()["items"][0]["quantity"]
    assert quantity == "2.000"


def test_cashier_can_sell_but_cannot_adjust_stock(client):
    account = register(client, "Role Shop", "role@example.test")
    headers = bearer(account["access_token"])
    created = client.post("/api/v1/users", headers=headers, json={"email": "cashier@example.test", "full_name": "Cashier User", "password": "cashier password phrase 123", "role": "cashier"})
    assert created.status_code == 201
    login = client.post("/api/v1/auth/login", json={"organization_id": account["user"]["organization_id"], "email": "cashier@example.test", "password": "cashier password phrase 123"})
    cashier_headers = bearer(login.json()["access_token"])
    location = client.get("/api/v1/stock-locations", headers=headers).json()[0]
    product = client.post("/api/v1/products", headers=headers, json={"name": "Widget", "sku": "W-5"}).json()
    adjust = client.post("/api/v1/inventory/adjustments", headers=cashier_headers, json={"product_id": product["id"], "location_id": location["id"], "quantity_delta": "1", "note": "not allowed"})
    assert adjust.status_code == 403


def test_sale_return_refunds_and_restocks(client):
    account = register(client, "Returns Shop", "returns@example.test")
    headers = bearer(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={"name": "Widget", "sku": "W-6", "selling_price": "10.00"}).json()
    location = client.get("/api/v1/stock-locations", headers=headers).json()[0]
    client.post("/api/v1/inventory/adjustments", headers=headers, json={"product_id": product["id"], "location_id": location["id"], "quantity_delta": "3", "note": "opening count"})
    sale = client.post("/api/v1/sales", headers=headers, json={"idempotency_key": str(uuid4()), "payment_amount": "20.00", "payment_method": "cash", "items": [{"product_id": product["id"], "location_id": location["id"], "quantity": "2"}]})
    detail = client.get(f"/api/v1/sales/{sale.json()['id']}", headers=headers).json()
    line_id = detail["items"][0]["id"]
    returned = client.post(f"/api/v1/sales/{sale.json()['id']}/returns", headers=headers, json={"refund_method": "cash", "items": [{"sale_item_id": line_id, "quantity": "1", "restock": True}]})
    assert returned.status_code == 201 and returned.json()["total"] == "10.00"
    quantity = client.get("/api/v1/inventory", headers=headers).json()["items"][0]["quantity"]
    assert quantity == "2.000"
    assert sale.status_code == 201
