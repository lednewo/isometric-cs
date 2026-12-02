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
  const CartModel({required this.items, this.couponCode = '', this.discountPercent = 0});

  factory CartModel.fromJson(Map<String, dynamic> json) => CartModel(
        items: (json['items'] as List<dynamic>)
            .map((e) => CartItem.fromJson(e as Map<String, dynamic>))
            .toList(),
        couponCode: json['couponCode'] as String,
        discountPercent: json['discountPercent'] as int,
      );

  final List<CartItem> items;
  final String couponCode;
  final int discountPercent;

  int get subtotalCents => items.fold(0, (sum, i) => sum + i.priceCents * i.quantity);

  int get totalCents => subtotalCents - (subtotalCents * discountPercent ~/ 100);

  CartModel applyCoupon(String code, int percent) =>
      CartModel(items: items, couponCode: code, discountPercent: percent);

  Map<String, dynamic> toJson() => {
        'items': items.map((i) => i.toJson()).toList(),
        'couponCode': couponCode,
        'discountPercent': discountPercent,
      };
}
