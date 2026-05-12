/// 箱子数据模型（来自后端API）
class CaseItem {
  final String name;
  final double youpinPrice;
  final double? steamPrice;
  final double? discountRatio;
  final String? volume;
  final String? steamName;
  final bool steamSuccess;

  CaseItem({
    required this.name,
    required this.youpinPrice,
    this.steamPrice,
    this.discountRatio,
    this.volume,
    this.steamName,
    this.steamSuccess = false,
  });

  factory CaseItem.fromJson(Map<String, dynamic> json) {
    return CaseItem(
      name: json['name'] ?? '',
      youpinPrice: (json['youpin_price'] ?? 0).toDouble(),
      steamPrice: json['steam_price']?.toDouble(),
      discountRatio: json['discount_ratio']?.toDouble(),
      volume: json['volume'],
      steamName: json['steam_name'],
      steamSuccess: json['steam_success'] ?? false,
    );
  }

  bool get isWorthBuying => discountRatio != null && discountRatio! < 1.0;
}
