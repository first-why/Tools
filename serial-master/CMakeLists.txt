cmake_minimum_required(VERSION 3.18)
project(SerialMaster VERSION 1.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTORCC ON)
if(MSVC)
    add_compile_options(/utf-8 /permissive- /Zc:__cplusplus /W4)
    add_compile_definitions(NOMINMAX)
else()
    add_compile_options(-Wall -Wextra -Wpedantic)
endif()

find_package(QT NAMES Qt6 Qt5 REQUIRED COMPONENTS Widgets SerialPort)
find_package(Qt${QT_VERSION_MAJOR} REQUIRED COMPONENTS Widgets SerialPort)

if(QT_VERSION_MAJOR EQUAL 5 AND Qt5Core_VERSION VERSION_LESS 5.15)
    message(FATAL_ERROR "Qt 5.15 or newer is required")
endif()

add_library(workbench STATIC
    resources/controls.qrc
    src/ui.cpp
    src/guide.cpp
    src/protocol.cpp
    src/monitor.cpp
    src/monitorwindow.cpp
    src/rtu.cpp
    src/traffic.cpp
    src/registers.cpp
    src/modbuspage.cpp
    src/mbview.cpp
    src/plot.cpp
    src/session.cpp
    src/window.cpp
)
target_include_directories(workbench PUBLIC src)
target_link_libraries(workbench PUBLIC Qt${QT_VERSION_MAJOR}::Widgets Qt${QT_VERSION_MAJOR}::SerialPort)

add_executable(SerialMaster WIN32 src/main.cpp)
if(WIN32)
    target_include_directories(${PROJECT_NAME} PRIVATE resources)
    target_sources(SerialMaster PRIVATE resources/app.rc)
endif()
target_link_libraries(SerialMaster PRIVATE workbench)
install(TARGETS SerialMaster RUNTIME DESTINATION .)

include(CTest)
if(BUILD_TESTING)
    find_package(Qt${QT_VERSION_MAJOR} REQUIRED COMPONENTS Test)
    add_executable(SerialMasterTests tests/tests.cpp)
    target_link_libraries(SerialMasterTests PRIVATE workbench Qt${QT_VERSION_MAJOR}::Test)
    add_test(NAME SerialMasterTests COMMAND SerialMasterTests)
    set_tests_properties(SerialMasterTests PROPERTIES ENVIRONMENT "QT_QPA_PLATFORM=offscreen")
endif()
