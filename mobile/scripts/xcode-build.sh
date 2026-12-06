#!/bin/sh
# Xcode pre-build step for the iOS app: copies the built game into iosApp/web and builds the Kotlin
# framework. Xcode doesn't load your shell profile, and a Mac can have an old Java 8 plugin on its path,
# so this finds a real JDK 17+ first. Output is also saved to mobile/build/xcode-gradle.log.
set -u
cd "$(dirname "$0")/.." || exit 1
mkdir -p build
LOG=build/xcode-gradle.log

# True when $1 is a JDK (has javac) of version 17 or newer.
jdk_ok() {
  [ -x "$1/bin/javac" ] || return 1
  v=$("$1/bin/java" -XshowSettings:properties -version 2>&1 | awk -F'= ' '/java.specification.version/ {print $2}')
  [ "${v%%.*}" -ge 17 ] 2>/dev/null
}

# Prints the first usable JDK: the current one, the shell's, registered JDKs, then IDE and Homebrew ones.
find_jdk() {
  for c in "${JAVA_HOME:-}" \
           "$(zsh -lic 'echo $JAVA_HOME' 2>/dev/null | tail -1)" \
           "$(/usr/libexec/java_home -v 17+ 2>/dev/null)" \
           "/Applications/Android Studio.app/Contents/jbr/Contents/Home" \
           "/Applications/Android Studio Preview.app/Contents/jbr/Contents/Home" \
           "/Applications/IntelliJ IDEA.app/Contents/jbr/Contents/Home" \
           "/Applications/IntelliJ IDEA CE.app/Contents/jbr/Contents/Home" \
           "/Applications/IntelliJ IDEA Ultimate.app/Contents/jbr/Contents/Home" \
           /Library/Java/JavaVirtualMachines/*/Contents/Home \
           "$HOME"/Library/Java/JavaVirtualMachines/*/Contents/Home \
           /usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home \
           /usr/local/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home \
           /usr/local/opt/openjdk/libexec/openjdk.jdk/Contents/Home \
           /opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home \
           /opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home \
           /opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home \
           "$HOME/.sdkman/candidates/java/current"; do
    if [ -n "$c" ] && jdk_ok "$c"; then echo "$c"; return 0; fi
  done
  return 1
}

{
  if JDK=$(find_jdk); then
    export JAVA_HOME="$JDK"
    export PATH="$JAVA_HOME/bin:$PATH"
    echo "Using JDK: $JAVA_HOME"
    ./gradlew syncIosWeb :shared:embedAndSignAppleFrameworkForXcode
  else
    echo "error: No JDK 17 or newer found. Install one with: brew install --cask temurin@17"
    echo "       (or install Android Studio, which includes one), then build again."
    false
  fi
} > "$LOG" 2>&1
status=$?
cat "$LOG"
exit $status
