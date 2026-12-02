class CartItem {
  const CartItem({required this.sku, required this.priceCents, required this.quantity});

  factory CartItem.fromJson(Map<String, dynamic> json) => CartItem(
        sku: json['sku'] as String,
        priceCents: json['priceCents'] as int,
        quantity: json['quantity'] as int,
      );

  final String sku;
  final int priceCents;
  final int quantity;

  Map<String, dynamic> toJson() => {'sku': sku, 'priceCents': priceCents, 'quantity': quantity};
}

class CartModel {
  const CartModel({required this.items});

  factory CartModel.fromJson(Map<String, dynamic> json) => CartModel(
        items: (json['items'] as List<dynamic>)
            .map((e) => CartItem.fromJson(e as Map<String, dynamic>))
            .toList(),
      );

  final List<CartItem> items;

  int get totalCents => items.fold(0, (sum, i) => sum + i.priceCents * i.quantity);

  Map<String, dynamic> toJson() => {'items': items.map((i) => i.toJson()).toList()};
}
