import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/case_item.dart';
import '../models/buy_record.dart';

/// 后端API服务
class ApiService {
  // 后端地址（手机和电脑在同一局域网时用电脑IP）
  // 默认用localhost让用户手动切换
  static const String defaultBaseUrl = 'http://localhost:5188';

  final String baseUrl;

  ApiService({String? baseUrl}) : baseUrl = baseUrl ?? defaultBaseUrl;

  /// 获取箱子列表
  Future<List<CaseItem>> getCases() async {
    try {
      final resp = await http.get(
        Uri.parse('$baseUrl/api/cases'),
        headers: {'Accept': 'application/json'},
      ).timeout(const Duration(seconds: 30));

      if (resp.statusCode == 200) {
        final data = jsonDecode(resp.body);
        if (data['success'] == true && data['data'] != null) {
          return (data['data'] as List)
              .map((e) => CaseItem.fromJson(e))
              .toList();
        }
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  /// 获取Steam单个价格
  Future<Map<String, dynamic>?> getSteamPrice(String hashName) async {
    try {
      final resp = await http.get(
        Uri.parse('$baseUrl/api/steam/${Uri.encodeComponent(hashName)}'),
        headers: {'Accept': 'application/json'},
      ).timeout(const Duration(seconds: 15));

      if (resp.statusCode == 200) {
        return jsonDecode(resp.body);
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  /// 获取买入记录
  Future<List<BuyRecord>> getRecords() async {
    try {
      final resp = await http.get(
        Uri.parse('$baseUrl/api/records'),
        headers: {'Accept': 'application/json'},
      ).timeout(const Duration(seconds: 10));

      if (resp.statusCode == 200) {
        final data = jsonDecode(resp.body);
        if (data['success'] == true && data['data'] != null) {
          return (data['data'] as List)
              .map((e) => BuyRecord.fromJson(e))
              .toList();
        }
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  /// 添加买入记录
  Future<bool> addRecord({
    required String caseName,
    required double buyPrice,
    required int buyCount,
    String? buyDate,
    String? note,
  }) async {
    try {
      final resp = await http.post(
        Uri.parse('$baseUrl/api/records'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'case_name': caseName,
          'buy_price': buyPrice,
          'buy_count': buyCount,
          'buy_date': buyDate ?? DateTime.now().toIso8601String().split('T')[0],
          'note': note ?? '',
        }),
      ).timeout(const Duration(seconds: 10));

      return resp.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  /// 删除记录
  Future<bool> deleteRecord(int id) async {
    try {
      final resp = await http.delete(
        Uri.parse('$baseUrl/api/records/$id'),
      ).timeout(const Duration(seconds: 10));

      return resp.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  /// 健康检查
  Future<bool> healthCheck() async {
    try {
      final resp = await http.get(
        Uri.parse('$baseUrl/api/health'),
      ).timeout(const Duration(seconds: 5));
      return resp.statusCode == 200;
    } catch (e) {
      return false;
    }
  }
}
