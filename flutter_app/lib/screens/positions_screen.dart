import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';
import '../models/buy_record.dart';
import 'add_record_screen.dart';

/// 持仓页面：当前买入记录 + 冷却倒计时
class PositionsScreen extends StatefulWidget {
  const PositionsScreen({super.key});

  @override
  State<PositionsScreen> createState() => _PositionsScreenState();
}

class _PositionsScreenState extends State<PositionsScreen> {
  List<BuyRecord> _records = [];
  bool _loading = true;
  String? _error;
  String _backendUrl = 'http://localhost:5188';

  @override
  void initState() {
    super.initState();
    _fetchRecords();
  }

  Future<void> _fetchRecords() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final resp = await http.get(
        Uri.parse('$_backendUrl/api/records'),
        headers: {'Accept': 'application/json'},
      ).timeout(const Duration(seconds: 10));

      if (resp.statusCode == 200) {
        final data = jsonDecode(resp.body);
        if (data['success'] == true && data['data'] != null) {
          setState(() {
            _records = (data['data'] as List)
                .map((e) => BuyRecord.fromJson(e))
                .toList();
            _loading = false;
          });
          return;
        }
      }
      setState(() {
        _error = '获取记录失败';
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = '连接失败';
        _loading = false;
      });
    }
  }

  Future<void> _deleteRecord(int id) async {
    try {
      final resp = await http.delete(
        Uri.parse('$_backendUrl/api/records/$id'),
      ).timeout(const Duration(seconds: 10));

      if (resp.statusCode == 200) {
        setState(() {
          _records.removeWhere((r) => r.id == id);
        });
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('已删除')),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('删除失败: $e')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('我的持仓'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _fetchRecords,
          ),
        ],
      ),
      body: _buildBody(),
      floatingActionButton: FloatingActionButton(
        onPressed: () async {
          final result = await Navigator.push(
            context,
            MaterialPageRoute(builder: (_) => AddRecordScreen(backendUrl: _backendUrl)),
          );
          if (result == true) {
            _fetchRecords();
          }
        },
        child: const Icon(Icons.add),
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_error != null) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(_error!, style: const TextStyle(color: Colors.red)),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: _fetchRecords,
              child: const Text('重试'),
            ),
          ],
        ),
      );
    }

    if (_records.isEmpty) {
      return const Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.inventory_2_outlined, size: 64, color: Colors.grey),
            SizedBox(height: 16),
            Text('暂无持仓记录', style: TextStyle(color: Colors.grey)),
            SizedBox(height: 8),
            Text('点击 + 添加买入记录', style: TextStyle(color: Colors.grey, fontSize: 12)),
          ],
        ),
      );
    }

    // 按买入日期倒序
    final sorted = List<BuyRecord>.from(_records)
      ..sort((a, b) => b.buyDate.compareTo(a.buyDate));

    return RefreshIndicator(
      onRefresh: _fetchRecords,
      child: ListView.builder(
        padding: const EdgeInsets.all(8),
        itemCount: sorted.length,
        itemBuilder: (context, index) {
          final record = sorted[index];
          return _RecordCard(
            record: record,
            onDelete: () => _deleteRecord(record.id),
          );
        },
      ),
    );
  }
}

class _RecordCard extends StatelessWidget {
  final BuyRecord record;
  final VoidCallback onDelete;

  const _RecordCard({
    required this.record,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    final cooldown = record.cooldownRemaining;

    return Card(
      margin: const EdgeInsets.symmetric(vertical: 4, horizontal: 4),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    record.caseName,
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.delete_outline, size: 20),
                  onPressed: () => _confirmDelete(context),
                  color: Colors.red[300],
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                _InfoTag(
                  label: '买入价',
                  value: '¥${record.buyPrice.toStringAsFixed(2)}',
                ),
                const SizedBox(width: 16),
                _InfoTag(
                  label: '数量',
                  value: '${record.buyCount}',
                ),
                const SizedBox(width: 16),
                _InfoTag(
                  label: '均价',
                  value: '¥${record.avgPrice.toStringAsFixed(2)}',
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Icon(Icons.calendar_today, size: 14, color: Colors.grey[600]),
                const SizedBox(width: 4),
                Text(
                  '买入: ${record.buyDate}',
                  style: TextStyle(fontSize: 12, color: Colors.grey[600]),
                ),
                const Spacer(),
                if (cooldown != null) ...[
                  const Icon(Icons.timer_outlined, size: 14, color: Colors.orange),
                  const SizedBox(width: 4),
                  Text(
                    '冷却: ${_formatDuration(cooldown)}',
                    style: const TextStyle(fontSize: 12, color: Colors.orange),
                  ),
                ] else ...[
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: Colors.green,
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: const Text(
                      '可上架',
                      style: TextStyle(color: Colors.white, fontSize: 11),
                    ),
                  ),
                ],
              ],
            ),
            if (record.note.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(
                  record.note,
                  style: TextStyle(fontSize: 12, color: Colors.grey[600]),
                ),
              ),
          ],
        ),
      ),
    );
  }

  String _formatDuration(Duration d) {
    if (d.inDays > 0) {
      return '${d.inDays}天${d.inHours % 24}小时';
    } else if (d.inHours > 0) {
      return '${d.inHours}小时${d.inMinutes % 60}分';
    } else {
      return '${d.inMinutes}分';
    }
  }

  void _confirmDelete(BuildContext context) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('删除记录'),
        content: Text('确定删除 "${record.caseName}" 的记录吗？'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: () {
              Navigator.pop(ctx);
              onDelete();
            },
            style: FilledButton.styleFrom(backgroundColor: Colors.red),
            child: const Text('删除'),
          ),
        ],
      ),
    );
  }
}

class _InfoTag extends StatelessWidget {
  final String label;
  final String value;

  const _InfoTag({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontSize: 11, color: Colors.grey)),
        Text(value, style: const TextStyle(fontWeight: FontWeight.w500)),
      ],
    );
  }
}
