<?php

class VoiceCommandParser {
    
    public static function parse($text) {
        $text = strtolower(trim($text));
        
        // Remove trigger word if present (just in case)
        $text = preg_replace('/^ims\s+/', '', $text);

        // 1. PRODUCT OPERATIONS
        
        // Full Command: "add product [name] price [price] quantity [quantity] (category [category])"
        // Flexible with "rupees", "units", etc.
        if (preg_match('/add product (.+?) price (?:rs\.?\s*)?(\d+(\.\d{1,2})?)(?:\s*(?:rupees|rs|usd|\$))? quantity (\d+)(?:\s*(?:units|pcs|items))?(?: category (.+))?/i', $text, $matches)) {
            return [
                'intent' => 'add_product',
                'data' => [
                    'name' => trim($matches[1]),
                    'price' => $matches[2],
                    'quantity' => $matches[4],
                    'category' => isset($matches[5]) ? trim($matches[5]) : 'General'
                ],
                'confidence' => 1.0
            ];
        }

        // Partial Command: "add product [name]" (Missing Price/Qty)
        if (preg_match('/add product (.+)/', $text, $matches)) {
            $name = trim($matches[1]);
            return [
                'intent' => 'add_product_partial',
                'data' => [
                    'name' => $name
                ],
                'missing_slots' => ['price', 'quantity', 'category'],
                'message' => "I need the price, quantity, and category for $name. Please say the price.",
                'confidence' => 0.8
            ];
        }

        // Implicit Partial: "add [name]" (e.g. "Add Rice") assuming Product
        // Negative lookahead to ensure we don't catch "add supplier..."
        if (preg_match('/^add (?!product|supplier|purchase)(.+)/', $text, $matches)) {
            $name = trim($matches[1]);
            return [
                'intent' => 'add_product_partial',
                'data' => [
                    'name' => $name
                ],
                'missing_slots' => ['price', 'quantity', 'category'],
                'message' => "I need the price, quantity, and category for $name. Please say the price.",
                'confidence' => 0.7
            ];
        }

        // Update product {id or name} set price {amount}
        if (preg_match('/update product (.+?) set price (\d+(\.\d{1,2})?)/', $text, $matches)) {
            return [
                'intent' => 'update_product_price',
                'identifier' => trim($matches[1]),
                'price' => $matches[2]
            ];
        }

        // Update product {id or name} set quantity {number}
        if (preg_match('/update product (.+?) set quantity (\d+)/', $text, $matches)) {
            return [
                'intent' => 'update_product_stock',
                'identifier' => trim($matches[1]),
                'quantity' => $matches[2]
            ];
        }

        // Delete product {id or name}
        if (preg_match('/delete product (.+)/', $text, $matches)) {
            return [
                'intent' => 'delete_product',
                'identifier' => trim($matches[1])
            ];
        }

        // Undo last product operation
        if (strpos($text, 'undo last product operation') !== false) {
            return ['intent' => 'undo_product'];
        }

        // Undo product operation by ID (This is tricky via voice, usually "Undo last" is enough, but per spec)
        // Ignoring explicit ID undo for now as it's complex for voice, sticking to "Undo last" or general undo.
        
        // 2. SUPPLIER OPERATIONS
        
        // Add supplier {name} phone {number}
        if (preg_match('/add supplier (.+?) phone (.+)/', $text, $matches)) {
            return [
                'intent' => 'add_supplier',
                'name' => trim($matches[1]),
                'phone' => trim($matches[2])
            ];
        }

        // Update supplier {id} set phone {number} - Assuming ID is spoken? Or Name? 
        // Regex for ID might be digit, or Name string. Let's support name or ID.
        if (preg_match('/update supplier (.+?) set phone (.+)/', $text, $matches)) {
            return [
                'intent' => 'update_supplier_phone',
                'identifier' => trim($matches[1]),
                'phone' => trim($matches[2])
            ];
        }

        // Delete supplier {id}
        if (preg_match('/delete supplier (.+)/', $text, $matches)) {
            return [
                'intent' => 'delete_supplier',
                'identifier' => trim($matches[1])
            ];
        }

        // Undo last supplier operation
        if (strpos($text, 'undo last supplier operation') !== false) {
            return ['intent' => 'undo_supplier'];
        }

        // 3. PURCHASE OPERATIONS
        
        // Create purchase for product {name} quantity {number} supplier {name}
        if (preg_match('/create purchase for product (.+?) quantity (\d+) supplier (.+)/', $text, $matches)) {
            return [
                'intent' => 'create_purchase',
                'product_name' => trim($matches[1]),
                'quantity' => $matches[2],
                'supplier_name' => trim($matches[3])
            ];
        }
        
        // Update purchase {id} - What to update? Spec says "Update purchase {id}". 
        // Usually implies status? Let's assume status update to 'Completed' just like the UI code I read.
        if (preg_match('/update purchase (.+)/', $text, $matches)) {
            return [
                'intent' => 'update_purchase_status',
                'identifier' => trim($matches[1]),
                'status' => 'Completed' 
            ];
        }

        // Delete purchase {id}
        if (preg_match('/delete purchase (.+)/', $text, $matches)) {
            return [
                'intent' => 'delete_purchase',
                'identifier' => trim($matches[1])
            ];
        }

        // Undo last purchase
        if (strpos($text, 'undo last purchase') !== false) {
            return ['intent' => 'undo_purchase'];
        }
        
        // General Undo
        if ($text === 'undo') {
            return ['intent' => 'undo_last_global'];
        }

        return ['intent' => 'unknown'];
    }
}
?>
