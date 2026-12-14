#!/bin/bash
#
# B 阶段：生产配置只读核验（Shell Wrapper for Python v5）
#
# 目标: 核验实际运行的 Stagent daemon 进程中的 STAGENT_VERIFICATION_IMAGE 环境变量
# 实现: 调用 Python 辅助脚本处理进程身份验证、environ 字节读取和 PID 复用防护
# 约束: 只读核验，不修改配置，不重启 daemon，不输出其他环境变量或凭据
#
# v5 修订（2026-12-14）：
# - 修复 P0-2: 移除 set -e，使用条件判断捕获退出码
#

# v5: 移除 set -e，改用显式错误检查
set -uo pipefail

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PYTHON_SCRIPT="$SCRIPT_DIR/verify_daemon_config.py"

# 检查 Python 脚本是否存在
if [[ ! -f "$PYTHON_SCRIPT" ]]; then
    echo -e "${RED}错误: Python 脚本不存在${NC}"
    echo "预期路径: $PYTHON_SCRIPT"
    exit 1
fi

# 检查 Python 3 是否可用
if ! command -v python3 &>/dev/null; then
    echo -e "${RED}错误: 需要 Python 3${NC}"
    echo "请安装 Python 3.7 或更高版本"
    exit 1
fi

# 显示警告
echo ""
echo -e "${YELLOW}警告: 此脚本将读取实际运行的 Stagent daemon 进程环境变量${NC}"
echo ""
echo "操作: 只读核验，不修改配置，不重启 daemon"
echo "范围: 只检查 STAGENT_VERIFICATION_IMAGE 变量"
echo "目的: 验证生产配置是否与 P1.81 合规要求一致"
echo ""
echo -n "是否继续？ (yes/no): "
read -r CONFIRMATION

if [[ "$CONFIRMATION" != "yes" ]]; then
    echo "核验已取消"
    exit 0
fi

echo ""
echo "====================================================================="
echo ""

# v5 修复 P0-2: 使用条件判断包裹 Python 调用，可靠捕获退出码
# 传递 PID 参数（如果有）
RESULT=0
if [[ $# -gt 0 ]]; then
    echo "使用指定 PID: $1"
    if python3 "$PYTHON_SCRIPT" "$1"; then
        RESULT=0
    else
        RESULT=$?
    fi
else
    echo "自动搜索 Stagent daemon 进程"
    if python3 "$PYTHON_SCRIPT"; then
        RESULT=0
    else
        RESULT=$?
    fi
fi

echo ""
echo "====================================================================="
echo ""

if [[ $RESULT -eq 0 ]]; then
    echo -e "${GREEN}核验完成${NC}"
else
    echo -e "${RED}核验未通过或遇到错误（退出码: $RESULT）${NC}"
fi

exit $RESULT
