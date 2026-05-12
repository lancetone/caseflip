/// 买入记录模型
class BuyRecord {
  final int id;
  final String caseName;
  final double buyPrice;
  final int buyCount;
  final String buyDate;
  final String note;
  final String createdAt;

  BuyRecord({
    required this.id,
    required this.caseName,
    required this.buyPrice,
    required this.buyCount,
    required this.buyDate,
    this.note = '',
    required this.createdAt,
  });

  factory BuyRecord.fromJson(Map<String, dynamic> json) {
    return BuyRecord(
      id: json['id'] ?? 0,
      caseName: json['case_name'] ?? '',
      buyPrice: (json['buy_price'] ?? 0).toDouble(),
      buyCount: json['buy_count'] ?? 0,
      buyDate: json['buy_date'] ?? '',
      note: json['note'] ?? '',
      createdAt: json['created_at'] ?? '',
    );
  }

  /// 计算冷却剩余时间
  Duration? get cooldownRemaining {
    final bought = DateTime.parse(buyDate);
    final cooldownEnd = bought.add(const Duration(days: 7));
    final now = DateTime.now();
    if (now.isAfter(cooldownEnd)) return null;
    return cooldownEnd.difference(now);
  }

  bool get isCooling => cooldownRemaining != null;

  /// 计算均价（人民币）
  double get avgPrice => buyPrice / buyCount;
}
