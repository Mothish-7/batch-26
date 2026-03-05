<?php
/**
 * PricingEngine.php - Centralized ERP-grade Pricing Engine
 * Handles tiered rules, special customer rates, tax calculations, and multi-company safety.
 */

class PricingEngine {
    private $pdo;
    private $companyId;
    private $settings = [];

    public function __construct($pdo, $companyId) {
        $this->pdo = $pdo;
        $this->companyId = $companyId;
        $this->loadSettings();
    }

    private function loadSettings() {
        $stmt = $this->pdo->prepare("SELECT setting_key, setting_value FROM system_settings WHERE company_id = ?");
        $stmt->execute([$this->companyId]);
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $this->settings[$row['setting_key']] = $row['setting_value'];
        }
    }

    /**
     * getFinalPrice - Resolve deterministic price based on hierarchy and rules
     */
    public function getFinalPrice($productId, $customerId = null, $quantity = 1) {
        $today = date('Y-m-d');
        
        // 1. Fetch Product Data (Multi-company safe)
        $stmt = $this->pdo->prepare("
            SELECT id, price as retail_price, wholesale_price, cost_price, 
                   min_wholesale_qty, tax_percent, price_includes_tax, price_effective_from
            FROM products 
            WHERE id = ? AND company_id = ?
        ");
        $stmt->execute([$productId, $this->companyId]);
        $product = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$product) {
            throw new Exception("Product not found or access denied.");
        }

        // 2. Scheduled Price Activation Check
        if ($product['price_effective_from'] && $product['price_effective_from'] > $today) {
             // If price is scheduled for future, we might need a way to get the "current" price 
             // but usually price_effective_from is set AFTER a change. 
             // For now, let's assume if it hasn't reached the date, we use current fields.
        }

        $basePrice = 0;
        $pricingType = 'Retail';
        $ruleId = null;

        // 3. SPECIAL PRICING (Highest Priority)
        if ($customerId) {
            $stmtSpecial = $this->pdo->prepare("
                SELECT special_price, special_discount_percent, id
                FROM customer_special_prices
                WHERE company_id = ? AND customer_id = ? AND product_id = ? 
                  AND is_active = 1 
                  AND (valid_from IS NULL OR valid_from <= ?) 
                  AND (valid_to IS NULL OR valid_to >= ?)
            ");
            $stmtSpecial->execute([$this->companyId, $customerId, $productId, $today, $today]);
            $special = $stmtSpecial->fetch(PDO::FETCH_ASSOC);

            if ($special) {
                if ($special['special_price'] !== null && $special['special_price'] > 0) {
                    $basePrice = (float)$special['special_price'];
                    $pricingType = 'Special';
                    $ruleId = $special['id'];
                    return $this->finalizePrice($basePrice, $product, $pricingType, $ruleId);
                } else if ($special['special_discount_percent'] > 0) {
                    // Apply discount on WHOLESALE price as per logic "special_final = wholesale_price - (wholesale_price × special_discount / 100)"
                    $targetPrice = (float)($product['wholesale_price'] ?: $product['retail_price']);
                    $basePrice = $targetPrice * (1 - ($special['special_discount_percent'] / 100));
                    $pricingType = 'Special';
                    $ruleId = $special['id'];
                    return $this->finalizePrice($basePrice, $product, $pricingType, $ruleId);
                }
            }
        }

        // 4. DETERMINE BASE PRICE (Wholesale vs Retail)
        if ($quantity >= (int)$product['min_wholesale_qty']) {
            $basePrice = (float)($product['wholesale_price'] ?: $product['retail_price']);
            $pricingType = 'Wholesale';
        } else {
            $basePrice = (float)$product['retail_price'];
            $pricingType = 'Retail';
        }

        // 5. BULK DISCOUNT (Deterministic Resolution)
        $stmtBulk = $this->pdo->prepare("
            SELECT id, discount_percent 
            FROM bulk_discount_rules 
            WHERE company_id = ? AND (product_id = ? OR product_id IS NULL)
              AND is_active = 1 AND min_qty <= ?
            ORDER BY min_qty DESC, priority DESC, created_at DESC
            LIMIT 1
        ");
        $stmtBulk->execute([$this->companyId, $productId, $quantity]);
        $bulk = $stmtBulk->fetch(PDO::FETCH_ASSOC);

        if ($bulk) {
            $basePrice = $basePrice * (1 - ($bulk['discount_percent'] / 100));
            $pricingType = 'Bulk';
            $ruleId = $bulk['id'];
        }

        return $this->finalizePrice($basePrice, $product, $pricingType, $ruleId);
    }

    /**
     * finalizePrice - Apply tax and margin validation
     */
    private function finalizePrice($finalPrice, $product, $pricingType, $ruleId) {
        $costPrice = (float)$product['cost_price'];
        
        // 1. Margin Validation
        if ($finalPrice < $costPrice) {
            $allowBelowCost = ($this->settings['allow_below_cost_sale'] ?? '0') === '1';
            if (!$allowBelowCost) {
                throw new Exception("Selling price ($finalPrice) cannot be below cost price ($costPrice).");
            }
        }

        // 2. Tax Calculation
        $taxPercent = (float)$product['tax_percent'];
        $taxAmount = 0;
        $totalWithTax = $finalPrice;

        if ($product['price_includes_tax']) {
            $taxAmount = $finalPrice - ($finalPrice / (1 + ($taxPercent / 100)));
            $priceWithoutTax = $finalPrice - $taxAmount;
        } else {
            $taxAmount = $finalPrice * ($taxPercent / 100);
            $totalWithTax = $finalPrice + $taxAmount;
            $priceWithoutTax = $finalPrice;
        }

        return [
            'unit_price' => round($finalPrice, 2), // This is the base/discounted price
            'price_without_tax' => round($priceWithoutTax, 2),
            'tax_amount' => round($taxAmount, 2),
            'total_price' => round($totalWithTax, 2),
            'pricing_type' => $pricingType,
            'rule_id' => $ruleId,
            'margin_percent' => $costPrice > 0 ? round((($finalPrice - $costPrice) / $costPrice) * 100, 2) : 100
        ];
    }
}
