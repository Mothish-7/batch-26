<?php

class VoiceAgentAction {
    private $pdo;
    private $companyId;
    private $userId;

    public function __construct($pdo, $companyId, $userId) {
        $this->pdo = $pdo;
        $this->companyId = $companyId;
        $this->userId = $userId;
    }

    private function logOperation($operationType, $tableName, $recordId, $previousData = null) {
        $stmt = $this->pdo->prepare("INSERT INTO operation_logs (company_id, user_id, operation_type, table_name, record_id, previous_data) VALUES (?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            $this->companyId,
            $this->userId,
            $operationType,
            $tableName,
            $recordId,
            $previousData ? json_encode($previousData) : null
        ]);
    }

    private function getRecord($table, $identifier, $isId = false) {
        $sql = "SELECT * FROM $table WHERE company_id = ? AND ";
        if ($isId) {
            $sql .= "id = ?";
        } else {
             // Suppliers has 'company_name', other tables 'name' or 'po_id'
             if ($table === 'suppliers') {
                 $sql .= "company_name = ?";
             } elseif ($table === 'purchase_orders') {
                 $sql = "SELECT * FROM purchase_orders WHERE company_id = ? AND po_id = ?";
             } else {
                 $sql .= "name = ?";
             }
        }
        
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([$this->companyId, $identifier]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    // --- PRODUCTS ---

    public function addProduct($name, $price, $quantity, $category = 'General') {
        $existing = $this->getRecord('products', $name);
        if ($existing) return ['status' => 'error', 'message' => 'Product already exists.'];

        $sku = strtoupper(substr($name, 0, 3)) . '-' . rand(1000, 9999);
        // Generate Barcode (EAN-13 style or random 12 digit + checksum? For now simple 12 digit)
        // Or just use SKU? User asked for barcode to be generated.
        $barcode = rand(100000000000, 999999999999); 
        
        // Quantity is now BIGINT in database, no need to cap at INT_MAX
        
        $stmt = $this->pdo->prepare("INSERT INTO products (company_id, name, sku, barcode, category, price, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([$this->companyId, $name, $sku, $barcode, $category, $price, $quantity]);
        $id = $this->pdo->lastInsertId();

        $this->logOperation('INSERT', 'products', $id);
        return ['status' => 'success', 'message' => "Product $name added to $category with barcode."];
    }

    public function updateProduct($identifier, $field, $value) {
        $isId = is_numeric($identifier);
        $product = $this->getRecord('products', $identifier, $isId);
        if (!$product) return ['status' => 'error', 'message' => 'Product not found.'];

        $this->logOperation('UPDATE', 'products', $product['id'], $product);

        $stmt = $this->pdo->prepare("UPDATE products SET $field = ? WHERE id = ?");
        $stmt->execute([$value, $product['id']]);

        return ['status' => 'success', 'message' => "Product updated."];
    }

    public function deleteProduct($identifier) {
        $isId = is_numeric($identifier);
        $product = $this->getRecord('products', $identifier, $isId);
        if (!$product) return ['status' => 'error', 'message' => 'Product not found.'];

        $this->logOperation('DELETE', 'products', $product['id'], $product);

        $stmt = $this->pdo->prepare("DELETE FROM products WHERE id = ?");
        $stmt->execute([$product['id']]);

        return ['status' => 'success', 'message' => "Product deleted."];
    }

    // --- SUPPLIERS ---

    public function addSupplier($name, $phone) {
         $stmtCheck = $this->pdo->prepare("SELECT * FROM suppliers WHERE company_id = ? AND company_name = ?");
         $stmtCheck->execute([$this->companyId, $name]);
         if ($stmtCheck->fetch()) return ['status' => 'error', 'message' => 'Supplier already exists.'];

         $stmt = $this->pdo->prepare("INSERT INTO suppliers (company_id, company_name, phone) VALUES (?, ?, ?)");
         $stmt->execute([$this->companyId, $name, $phone]);
         $id = $this->pdo->lastInsertId();

         $this->logOperation('INSERT', 'suppliers', $id);
         return ['status' => 'success', 'message' => "Supplier $name added."];
    }

    public function updateSupplier($identifier, $field, $value) {
         $isId = is_numeric($identifier);
         $supplier = $this->getRecord('suppliers', $identifier, $isId);
         if (!$supplier) return ['status' => 'error', 'message' => 'Supplier not found.'];
 
         $this->logOperation('UPDATE', 'suppliers', $supplier['id'], $supplier);
 
         $stmt = $this->pdo->prepare("UPDATE suppliers SET $field = ? WHERE id = ?");
         $stmt->execute([$value, $supplier['id']]);
 
         return ['status' => 'success', 'message' => "Supplier updated."];
    }

    public function deleteSupplier($identifier) {
        $isId = is_numeric($identifier);
        $supplier = $this->getRecord('suppliers', $identifier, $isId);
        if (!$supplier) return ['status' => 'error', 'message' => 'Supplier not found.'];

        $this->logOperation('DELETE', 'suppliers', $supplier['id'], $supplier);

        $stmt = $this->pdo->prepare("DELETE FROM suppliers WHERE id = ?");
        $stmt->execute([$supplier['id']]);

        return ['status' => 'success', 'message' => "Supplier deleted."];
    }

    // --- PURCHASES ---

    public function createPurchase($productName, $quantity, $supplierName) {
        $product = $this->getRecord('products', $productName);
        if (!$product) return ['status' => 'error', 'message' => "Product $productName not found."];

        $stmtS = $this->pdo->prepare("SELECT * FROM suppliers WHERE company_id = ? AND company_name = ?");
        $stmtS->execute([$this->companyId, $supplierName]);
        $supplier = $stmtS->fetch(PDO::FETCH_ASSOC);
        
        if (!$supplier) return ['status' => 'error', 'message' => "Supplier $supplierName not found."];

        $poId = 'PO-' . strtoupper(uniqid());
        $totalAmount = $product['price'] * $quantity;

        $stmt = $this->pdo->prepare("INSERT INTO purchase_orders (po_id, company_id, supplier_id, user_id, order_date, status, total_amount) VALUES (?, ?, ?, ?, CURDATE(), 'Pending', ?)");
        $stmt->execute([$poId, $this->companyId, $supplier['id'], $this->userId, $totalAmount]);
        $id = $this->pdo->lastInsertId();

        $stmtItem = $this->pdo->prepare("INSERT INTO purchase_order_items (po_id, product_sku, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?)");
        $stmtItem->execute([$poId, $product['sku'], $quantity, $product['price'], $totalAmount]);

        $this->logOperation('INSERT', 'purchase_orders', $id);
        
        return ['status' => 'success', 'message' => "Purchase order created."];
    }

    public function updatePurchaseStatus($identifier, $status) {
        // Identifier can be ID (int) or PO_ID (string)
        // Check if numeric, assume ID, else PO_ID
        $isNumeric = is_numeric($identifier);
        
        // Handling ambiguity between PO_ID and DB ID. PO_ID is usually string like 'PO-XXXX'. DB ID is int.
        // But PO_ID could be numeric if generated differently? No, uniqid is hex.
        
        $sql = "SELECT * FROM purchase_orders WHERE company_id = ? AND ";
        if ($isNumeric) {
            $sql .= "id = ?";
        } else {
            $sql .= "po_id = ?";
        }

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([$this->companyId, $identifier]);
        $po = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$po) return ['status' => 'error', 'message' => "Purchase order not found."];

        $this->logOperation('UPDATE', 'purchase_orders', $po['id'], $po);

        $stmtUp = $this->pdo->prepare("UPDATE purchase_orders SET status = ? WHERE id = ?");
        $stmtUp->execute([$status, $po['id']]);

        return ['status' => 'success', 'message' => "Purchase order updated to $status."];
    }

    public function deletePurchase($identifier) {
        $isNumeric = is_numeric($identifier);
        $sql = "SELECT * FROM purchase_orders WHERE company_id = ? AND ";
        if ($isNumeric) {
            $sql .= "id = ?";
        } else {
            $sql .= "po_id = ?";
        }

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([$this->companyId, $identifier]);
        $po = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$po) return ['status' => 'error', 'message' => "Purchase order not found."];

        $this->logOperation('DELETE', 'purchase_orders', $po['id'], $po);

        $stmtDel = $this->pdo->prepare("DELETE FROM purchase_orders WHERE id = ?");
        $stmtDel->execute([$po['id']]);

        return ['status' => 'success', 'message' => "Purchase order deleted."];
    }

    // --- UNDO ---

    public function undoLastOperation() {
        $stmt = $this->pdo->prepare("SELECT * FROM operation_logs WHERE company_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1");
        $stmt->execute([$this->companyId, $this->userId]);
        $log = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$log) return ['status' => 'error', 'message' => 'No operations to undo.'];

        $table = $log['table_name'];
        $id = $log['record_id'];
        $prevData = json_decode($log['previous_data'], true);

        try {
            $this->pdo->beginTransaction();

            if ($log['operation_type'] === 'INSERT') {
                $stmtDel = $this->pdo->prepare("DELETE FROM $table WHERE id = ?");
                $stmtDel->execute([$id]);
            } 
            elseif ($log['operation_type'] === 'UPDATE') {
                $setParts = [];
                $params = [];
                foreach ($prevData as $key => $value) {
                    if ($key === 'id' || $key === 'created_at' || $key === 'updated_at') continue;
                    $setParts[] = "$key = ?";
                    $params[] = $value;
                }
                $params[] = $id; 
                
                $sql = "UPDATE $table SET " . implode(', ', $setParts) . " WHERE id = ?";
                $stmtUp = $this->pdo->prepare($sql);
                $stmtUp->execute($params);
            } 
            elseif ($log['operation_type'] === 'DELETE') {
                 // Needs list of columns
                 $keys = array_keys($prevData);
                 $vals = array_fill(0, count($keys), '?');
                 $sql = "INSERT INTO $table (" . implode(', ', $keys) . ") VALUES (" . implode(', ', $vals) . ")";
                 $stmtIns = $this->pdo->prepare($sql);
                 $stmtIns->execute(array_values($prevData));
            }

            $stmtRem = $this->pdo->prepare("DELETE FROM operation_logs WHERE id = ?");
            $stmtRem->execute([$log['id']]);

            $this->pdo->commit();
            return ['status' => 'success', 'message' => 'Undo successful.'];
        } catch (Exception $e) {
            $this->pdo->rollBack();
            return ['status' => 'error', 'message' => 'Undo failed: ' . $e->getMessage()];
        }
    }
}
?>
