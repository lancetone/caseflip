import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';
import '../models/case_item.dart';

/// 主页：箱子列表 + 折扣比排序
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  List<CaseItem> _cases = [];
  bool _loading = true;
  String? _error;
  String _backendUrl = 'http://localhost:5188';
  final _urlController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _urlController.text = _backendUrl;
    _fetchCases();
  }

  @override
  void dispose() {
    _urlController.dispose();
    super.dispose();
  }

  Future<void> _fetchCases() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final resp = await http.get(
        Uri.parse('$_backendUrl/api/cases'),
        headers: {'Accept': 'application/json'},
      ).timeout(const Duration(seconds: 30));

      if (resp.statusCode == 200) {
        final data = jsonDecode(resp.body);
        if (data['success'] == true && data['data'] != null) {
          setState(() {
            _cases = (data['data'] as List)
                .map((e) => CaseItem.fromJson(e))
                .toList();
            _loading = false;
          });
          return;
        }
      }
      setState(() {
        _error = '获取数据失败';
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = '连接失败: $e\n请检查后端服务是否启动';
        _loading = false;
      });
    }
  }

  void _showUrlDialog() {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('设置后端地址'),
        content: TextField(
          controller: _urlController,
          decoration: const InputDecoration(
            hintText: 'http://localhost:5188',
            labelText: '后端地址',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: () {
              setState(() {
                _backendUrl = _urlController.text.trim();
              });
              Navigator.pop(ctx);
              _fetchCases();
            },
            child: const Text('确定'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('箱子行情'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _fetchCases,
          ),
          IconButton(
            icon: const Icon(Icons.settings),
            onPressed: _showUrlDialog,
          ),
        ],
      ),
      body: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error_outline, size: 64, color: Colors.red),
              const SizedBox(height: 16),
              Text(
                _error!,
                textAlign: TextAlign.center,
                style: const TextStyle(color: Colors.red),
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _fetchCases,
                child: const Text('重试'),
              ),
            ],
          ),
        ),
      );
    }

    if (_cases.isEmpty) {
      return const Center(
        child: Text('暂无数据'),
      );
    }

    // 按折扣比排序（值得买的排前面）
    final sorted = List<CaseItem>.from(_cases)
      ..sort((a, b) {
        if (a.discountRatio == null && b.discountRatio == null) return 0;
        if (a.discountRatio == null) return 1;
        if (b.discountRatio == null) return -1;
        return a.discountRatio!.compareTo(b.discountRatio!);
      });

    return RefreshIndicator(
      onRefresh: _fetchCases,
      child: ListView.builder(
        padding: const EdgeInsets.all(8),
        itemCount: sorted.length,
        itemBuilder: (context, index) {
          final c = sorted[index];
          return _CaseCard(caseItem: c);
        },
      ),
    );
  }
}

class _CaseCard extends StatelessWidget {
  final CaseItem caseItem;

  const _CaseCard({required this.caseItem});

  @override
  Widget build(BuildContext context) {
    final discount = caseItem.discountRatio;
    final isWorth = discount != null && discount < 1.0;

    Color ratioColor = Colors.grey;
    if (discount != null) {
      if (discount < 0.85) {
        ratioColor = Colors.green;
      } else if (discount < 0.95) {
        ratioColor = Colors.orange;
      } else if (discount < 1.0) {
        ratioColor = Colors.amber;
      } else {
        ratioColor = Colors.red;
      }
    }

    return Card(
      margin: const EdgeInsets.symmetric(vertical: 4, horizontal: 4),
      color: isWorth ? Colors.green.withOpacity(0.1) : null,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    caseItem.name,
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 15,
                    ),
                  ),
                ),
                if (isWorth)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: Colors.green,
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: const Text(
                      '值得买',
                      style: TextStyle(color: Colors.white, fontSize: 11),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                _PriceTag(
                  label: '优优价',
                  value: '¥${caseItem.youpinPrice.toStringAsFixed(2)}',
                  color: Colors.blue,
                ),
                const SizedBox(width: 12),
                if (caseItem.steamPrice != null)
                  _PriceTag(
                    label: 'Steam',
                    value: '¥${caseItem.steamPrice!.toStringAsFixed(2)}',
                    color: Colors.grey,
                  ),
                const Spacer(),
                if (discount != null)
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      const Text('折扣比', style: TextStyle(fontSize: 11, color: Colors.grey)),
                      Text(
                        discount.toStringAsFixed(3),
                        style: TextStyle(
                          color: ratioColor,
                          fontWeight: FontWeight.bold,
                          fontSize: 16,
                        ),
                      ),
                    ],
                  ),
              ],
            ),
            if (caseItem.volume != null)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  '成交量: ${caseItem.volume}',
                  style: const TextStyle(fontSize: 12, color: Colors.grey),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _PriceTag extends StatelessWidget {
  final String label;
  final String value;
  final Color color;

  const _PriceTag({
    required this.label,
    required this.value,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontSize: 11, color: Colors.grey)),
        Text(
          value,
          style: TextStyle(
            color: color,
            fontWeight: FontWeight.w500,
            fontSize: 14,
          ),
        ),
      ],
    );
  }
}
