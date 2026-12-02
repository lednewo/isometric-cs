#!/bin/bash
# =============================================================================
# create_project.sh — Cria um novo projeto Flutter a partir do repositório base
#
# Como rodar:
#   ./scripts/create_project.sh
#
# O script clona o repositório base-app, renomeia para o nome escolhido,
# atualiza package name, bundle IDs e nome do app nos flavors.
# =============================================================================

set -e

echo "Clonando o repositório base..."
git clone https://github.com/ANL-Software/base-app.git


echo ""
read -p "Digite o nome do seu projeto: " project_name

if [ -z "$project_name" ]; then
    echo "Nome do projeto não pode estar vazio!"
    exit 1
fi

# Converte o nome informado para um identificador válido de pacote Dart.
dart_package_name="$(printf '%s' "$project_name" | LC_ALL=C tr '[:upper:]' '[:lower:]' | LC_ALL=C sed -E 's/[^a-z0-9]+/_/g; s/^_+//; s/_+$//')"

case "$dart_package_name" in
    [a-z]*) ;;
    [0-9]*) dart_package_name="app_$dart_package_name" ;;
    *)
        echo "Não foi possível gerar um identificador Dart válido a partir de '$project_name'!"
        exit 1
        ;;
esac

echo ""
echo "Projeto '$project_name' será criado..."


if [ -d "base-app" ]; then
    mv base-app "$project_name"
    echo "Pasta renomeada para: $project_name"
else
    echo "Erro: Pasta base-app não encontrada!"
    exit 1
fi


cd "$project_name"

# Atualiza o nome do pacote Dart e as referências do template antes de remover
# o repositório original, pois o git grep usa os arquivos versionados.
while IFS= read -r -d '' file; do
    TEMPLATE_PACKAGE_NAME="$dart_package_name" TEMPLATE_APP_NAME="$project_name" \
        perl -0pi -e 's/isometric_cs/$ENV{TEMPLATE_PACKAGE_NAME}/g; s/isometric-cs/$ENV{TEMPLATE_APP_NAME}/g' "$file"
done < <(git grep -Ilz -e 'isometric_cs' -e 'isometric-cs' || true)


echo "Removendo vínculo com o repositório original..."
rm -rf .git

echo ""
echo "Alterando package name do Flutter..."
flutter pub run change_app_package_name:main com.andre.$dart_package_name

## mudanca a analisar o nome do projeto para criar os flavors
echo ""
echo "Corrigindo bundle IDs dos flavors no iOS..."
sed -i '' "s/com\.andre\.base-app/com.andre.$dart_package_name/g" "ios/Runner.xcodeproj/project.pbxproj"

echo ""
echo "Atualizando nome do app nos flavors (Android e iOS)..."
bash scripts/change_app_name.sh --base-name "$project_name" --all

flutter pub get

echo ""
echo "🎉 Configuração completa!"
echo "📁 Seu novo projeto '$project_name' está pronto para uso"
echo "📝 Instrução do projeto criada para a IA"
